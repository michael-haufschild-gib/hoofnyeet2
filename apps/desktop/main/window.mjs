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
  ipcMain.on('profile:ready', (event) => {
    if (!authorized(event)) return;
    profile.ready = true;
    notify();
  });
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

/** Bind the local protocol and its permissions to the exact session used for play. */
export function desktopWindow(BrowserWindow, session, root, bundle) {
  if (bundle.target !== 'desktop') throw new Error('Incorrect player package.');
  session.protocol.handle(
    'fury',
    playerReply(join(root, 'player'), bundle.files),
  );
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
    backgroundColor: '#14b6ef',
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
