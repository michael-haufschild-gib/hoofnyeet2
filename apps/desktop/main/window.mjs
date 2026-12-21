import { join } from 'node:path';
import { trustedFrame, sourceOrigin, playerReply } from './origin.mjs';

/** A Mac can reject moving the game into a new Space midway through a resize. */
export function displayCommand(platform) {
  if (platform !== 'darwin') return { role: 'togglefullscreen' };
  return {
    label: 'Toggle Full Screen',
    accelerator: 'Control+Command+F',
    click(_item, win) {
      if (!win || win.isDestroyed()) return;
      if (win.isSimpleFullScreen()) win.setSimpleFullScreen(false);
      else if (win.isFullScreen()) win.setFullScreen(false);
      else win.setSimpleFullScreen(true);
    },
  };
}

// Chromium can leave the document visible while a minimized game is unfocused.
function observeWindow(window, profile) {
  const { webContents } = window;
  let hidden = false;
  let minimized = false;
  let reported = 'visible';
  function notify(force = false) {
    const next = hidden || minimized ? 'hidden' : 'visible';
    if (
      !profile.ready ||
      profile.closing !== 'open' ||
      (!force && next === reported) ||
      window.isDestroyed() ||
      webContents.isCrashed()
    )
      return;
    webContents.send('profile:visibility', next);
    reported = next;
  }
  window.on('minimize', () => {
    minimized = true;
    notify();
  });
  window.on('restore', () => {
    minimized = false;
    notify();
  });
  window.on('hide', () => {
    hidden = true;
    notify();
  });
  window.on('show', () => {
    hidden = false;
    notify();
  });
  return notify;
}

async function leave(window, profile) {
  profile.closing = 'settling';
  await profile.files.close();
  profile.closing = 'leave';
  if (!window.isDestroyed()) window.close();
}

function finish(window, profile, event, done) {
  if (profile.closing === 'leave') return;
  event.preventDefault();
  if (profile.closing !== 'open') return;
  if (!profile.ready || window.webContents.isCrashed())
    return leave(window, profile);
  profile.closing = 'writing';
  const ticket = ++profile.ticket;
  profile.timer = setTimeout(() => void done(ticket, 'waiting'), 30000);
  window.webContents.send('profile:finish', ticket);
}

async function confirmDiscard(window, dialog, signal, waiting) {
  try {
    const choice = await dialog.showMessageBox(window, {
      signal,
      type: 'warning',
      buttons: ['Return to game', 'Quit without saving'],
      defaultId: 0,
      cancelId: 0,
      message: waiting
        ? 'Still waiting for the game to confirm your save.'
        : 'The latest progress could not be saved.',
      detail: waiting
        ? 'You can wait here or return to the game. Quitting now may lose recent progress.'
        : 'Return to the game to retry, or leave that progress behind.',
    });
    return choice.response === 1;
  } catch {
    if (!signal.aborted)
      process.stderr.write('Could not confirm quit. Keeping the game open.\n');
    return false;
  }
}

async function settleQuit(window, profile, dialog, notify, ticket, result) {
  if (
    profile.closing !== 'writing' ||
    ticket !== profile.ticket ||
    window.isDestroyed()
  )
    return;
  clearTimeout(profile.timer);
  // A slow renderer can still confirm this ticket while the sheet is open.
  profile.prompt?.abort();
  if (result === 'saved') return leave(window, profile);
  const waiting = result === 'waiting';
  if (!waiting) profile.closing = 'answering';
  const prompt = new AbortController();
  profile.prompt = prompt;
  const quit = await confirmDiscard(window, dialog, prompt.signal, waiting);
  // Electron resolves an aborted message box as a cancellation. Only a
  // player decision on the current sheet may reopen the profile.
  if (prompt.signal.aborted || window.isDestroyed()) return;
  profile.prompt = undefined;
  if (quit) return leave(window, profile);
  profile.closing = 'open';
  notify(true);
}

function bindFiles(ipcMain, files, authorized) {
  ipcMain.handle('profile:load', (event) => {
    if (!authorized(event)) throw new Error('Profile access denied.');
    return files.load();
  });
  ipcMain.handle('profile:commit', (event, job) => {
    if (!authorized(event)) throw new Error('Profile access denied.');
    return files.commit(job);
  });
}

function bindOpening(ipcMain, profile, authorized, notify) {
  // Renderer navigation is locked. Only main may restart a failed opening,
  // before there can be a live checkpoint to discard.
  ipcMain.on('profile:retry', (event) => {
    if (authorized(event) && !profile.ready && profile.closing === 'open')
      event.sender.reload();
  });
  ipcMain.on('profile:ready', (event) => {
    if (!authorized(event)) return;
    profile.ready = true;
    notify();
  });
}

/** Only the game's main frame can use its profile. Closing drains the active revision once. */
export function attachProfile(window, ipcMain, files, dialog) {
  const profile = {
    files,
    ready: false,
    closing: 'open',
    ticket: 0,
    timer: undefined,
    prompt: undefined,
  };
  const notify = observeWindow(window, profile);
  const authorized = (event) =>
    !window.isDestroyed() && trustedFrame(event, window.webContents);
  bindFiles(ipcMain, files, authorized);
  bindOpening(ipcMain, profile, authorized, notify);
  const done = (ticket, result) =>
    settleQuit(window, profile, dialog, notify, ticket, result);
  window.on('close', (event) => finish(window, profile, event, done));
  window.on('closed', () => {
    clearTimeout(profile.timer);
    profile.prompt?.abort();
  });
  ipcMain.on('profile:finished', (event, ticket, ok) => {
    if (authorized(event))
      return done(ticket, ok === true ? 'saved' : 'failed');
  });
}

async function recoverEntry(game, dialog) {
  if (game.isDestroyed()) return;
  const message = 'A game file is missing or damaged.';
  try {
    const { response } = await dialog.showMessageBox(game, {
      type: 'error',
      message,
      detail:
        'Try reloading. If the problem continues, repair the installation.',
      buttons: ['Reload game', 'Quit'],
      defaultId: 0,
      cancelId: 1,
    });
    if (game.isDestroyed()) return;
    if (response === 0) game.webContents.reload();
    else game.close();
  } catch {
    if (game.isDestroyed()) return;
    dialog.showErrorBox('Hoof & Yeet', message);
    game.close();
  }
}

async function openingScripts(response) {
  const html = await response.clone().text();
  const tags = /<script\b[^>]*\ssrc="(\/assets\/[\w.-]+\.js)"/g;
  return new Set(
    Array.from(html.matchAll(tags), ([, path]) => sourceOrigin + path),
  );
}

// A missing static module leaves a loaded document without React. Only the
// verified document's own scripts qualify. Later imports have a recovery UI.
function openingReply(game, reply, dialog) {
  const painted = new Promise((resolve) => game.once('ready-to-show', resolve));
  let scripts;
  let broken = false;
  game.webContents.on('did-finish-load', async () => {
    scripts = undefined;
    if (!broken) return;
    broken = false;
    await painted;
    await recoverEntry(game, dialog);
  });
  return async (request) => {
    const { url, method } = request;
    const response = await reply(request);
    if (method !== 'GET') return response;
    if (url === sourceOrigin + '/' || url === sourceOrigin + '/index.html') {
      broken = false;
      scripts = await openingScripts(response);
    } else if (scripts?.delete(url) && !response.ok) broken = true;
    return response;
  };
}

/** Bind the local protocol and its permissions to the exact session used for play. */
export function desktopWindow(BrowserWindow, session, root, bundle, dialog) {
  if (bundle.target !== 'desktop') throw new Error('Incorrect player package.');
  const reply = playerReply(join(root, 'player'), bundle.files);
  session.setPermissionRequestHandler((_contents, _permission, callback) =>
    callback(false),
  );
  session.setPermissionCheckHandler(() => false);
  session.webRequest.onBeforeRequest(({ url }, reply) => {
    const local =
      url.startsWith(sourceOrigin + '/') ||
      url.startsWith('blob:' + sourceOrigin + '/') ||
      url.startsWith('data:');
    reply({ cancel: !local });
  });
  const deny = (event) => event.preventDefault();
  session.on('will-download', deny);
  const game = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 390,
    minHeight: 360,
    title: 'Hoof & Yeet',
    show: false,
    backgroundColor: '#391329',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(root, 'preload.cjs'),
      session,
      sandbox: true,
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
      webviewTag: false,
      devTools: false,
      spellcheck: false,
    },
  });
  // Let Chromium paint the local cartoon before uncovering the window.
  // Profile reads and the player's dynamic import may still be pending.
  game.once('ready-to-show', () => {
    if (!game.isDestroyed() && !game.isMinimized()) game.show();
  });
  session.protocol.handle('fury', openingReply(game, reply, dialog));
  game.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  for (const event of [
    'will-navigate',
    'will-frame-navigate',
    'will-redirect',
    'will-attach-webview',
  ])
    game.webContents.on(event, deny);
  return game;
}
