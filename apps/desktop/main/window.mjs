import { join } from 'node:path';
import { openDesktopRecords } from './files.mjs';
import { openDesktopPlayer, openingReply } from './recovery.mjs';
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
    const next = hidden || minimized || profile.covered ? 'hidden' : 'visible';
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

// An account change revokes access immediately. A normal discard sheet
// could otherwise reopen the prior user's game with a blocked writer.
async function explainAccountChange(dialog) {
  try {
    await dialog.showMessageBox({
      type: 'info',
      buttons: ['Close game'],
      message: 'The Steam account changed or became unavailable.',
      detail:
        'Your last confirmed save stays with its original account. Changes still in the game may be lost. Reopen Hoof & Yeet from Steam to play.',
    });
  } catch {
    process.stderr.write('Steam profile closed. Reopen the game from Steam.\n');
  }
}

function retireAccount(window, profile, dialog) {
  if (profile.closing === 'leave') return;
  const hide = () => {
    if (!window.isDestroyed()) window.hide();
  };
  window.on('show', hide);
  hide();
  if (profile.closing === 'settling') return;
  return leave(window, profile, dialog);
}

async function leave(window, profile, accountChange) {
  profile.closing = 'settling';
  clearTimeout(profile.timer);
  profile.prompt?.abort();
  const drain = profile.files.close();
  const notice = accountChange && explainAccountChange(accountChange);
  await Promise.all([drain, notice]);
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

// One offer and one confirmation. Only a fresh document can reopen disk writes.
async function inspectBackup(event, profile, authorized) {
  const { page } = profile;
  const active = () =>
    page === profile.page &&
    authorized(event) &&
    !profile.ready &&
    profile.closing === 'open';
  if (!active() || (page.backups ?? 2) >= 2)
    throw new Error('Backup access denied.');
  page.backups++;
  const rows = await profile.files.previous();
  if (!active()) throw new Error('Backup access denied.');
  return rows;
}

function bindFiles(ipcMain, profile, authorized) {
  const { files } = profile;
  // A slow read from a retired preload must not replace the writer's newer
  // revision map. Check the queued caller's frame again when the read ends.
  let opening;
  const done = () => {
    opening = undefined;
  };
  function load(event) {
    if (
      profile.closing !== 'open' ||
      !authorized(event) ||
      profile.page.backups
    )
      throw new Error('Profile access denied.');
    if (opening) {
      const next = () => load(event);
      return opening.then(next, next);
    }
    profile.page.backups = 0;
    opening = openDesktopRecords(files).finally(done);
    return opening;
  }
  ipcMain.handle('profile:load', load);
  ipcMain.handle('profile:previous', (event) => {
    if (opening) return Promise.reject(new Error('Read in progress.'));
    opening = inspectBackup(event, profile, authorized).finally(done);
    return opening;
  });
  ipcMain.handle('profile:commit', (event, job) => {
    if (!authorized(event) || profile.page.backups)
      throw new Error('Profile access denied.');
    return files.commit(job);
  });
}

function bindOpening(ipcMain, profile, authorized, notify) {
  // Renderer navigation is locked. Only main may restart a failed opening,
  // before there can be a live checkpoint to discard.
  ipcMain.on('profile:retry', (event) => {
    if (authorized(event) && !profile.ready && profile.closing === 'open')
      return profile.reload();
  });
  ipcMain.on('profile:ready', (event) => {
    if (!authorized(event) || profile.closing !== 'open') return;
    profile.ready = true;
    notify(profile.replacing);
    profile.replacing = false;
  });
}

// The origin handler and the close handshake must retire the same document.
const sessions = new WeakMap();

function sessionFor(game) {
  if (!sessions.has(game))
    sessions.set(game, {
      page: {},
      ready: false,
      closing: 'open',
      ticket: 0,
      reload: () => game.webContents.reload(),
    });
  return sessions.get(game);
}

function bindStore(ipcMain, store, window, profile, authorized) {
  const active = (event) =>
    authorized(event) && profile.ready && profile.closing === 'open';
  if (store.bigPicture)
    ipcMain.on('profile:digits', (event, ...rect) => {
      if (
        active(event) &&
        !profile.covered &&
        window.isFocused() &&
        !window.isMinimized()
      )
        store.keypad(rect);
    });
  ipcMain.on('profile:activity', (event, name, level) => {
    if (!profile.page.backups && active(event)) store.activity(name, level);
  });
}

/** Bind the main frame and return the opener for the first local document. */
export function attachProfile(window, ipcMain, files, dialog, store) {
  const profile = sessionFor(window);
  profile.files = files;
  const notify = observeWindow(window, profile);
  const authorized = (event) =>
    !profile.blocked &&
    !window.isDestroyed() &&
    trustedFrame(event, window.webContents);
  bindFiles(ipcMain, profile, authorized);
  if (store) bindStore(ipcMain, store, window, profile, authorized);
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
  const cover = (active) => {
    profile.covered = active;
    notify();
  };
  store?.attach(window, cover, () => {
    if (window.isDestroyed()) return;
    cover(true);
    return retireAccount(window, profile, dialog);
  });
  const drain = () => leave(window, profile);
  return () => openDesktopPlayer(window, profile, dialog, drain);
}

function playerRoutes(root, bundle, packs) {
  if (bundle.target !== 'desktop') throw new Error('Incorrect player package.');
  const base = playerReply(join(root, 'player'), bundle.files);
  if (!packs) return base;
  return (request) =>
    request.url.startsWith(sourceOrigin + '/packs/')
      ? packs.reply(request)
      : base(request);
}

function storeArguments(store) {
  if (!store) return [];
  return store.bigPicture
    ? ['--fury-activity', '--fury-keypad']
    : ['--fury-activity'];
}

/** Bind the local protocol and its permissions to the exact session used for play. */
export function desktopWindow(
  BrowserWindow,
  session,
  root,
  bundle,
  dialog,
  store,
) {
  const reply = playerRoutes(root, bundle, store?.packs);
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
    ...(store?.bigPicture ? { fullscreen: true } : {}),
    width: 1280,
    height: 800,
    minWidth: 390,
    minHeight: 360,
    title: 'Hoof & Yeet',
    icon: join(
      root,
      process.platform === 'win32' ? 'buttercup.ico' : 'buttercup.png',
    ),
    show: false,
    backgroundColor: '#391329',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(root, 'preload.cjs'),
      session,
      sandbox: true,
      nodeIntegration: false,
      additionalArguments: storeArguments(store),
      contextIsolation: true,
      webSecurity: true,
      webviewTag: false,
      devTools: false,
      spellcheck: false,
    },
  });
  // Let Chromium paint the local cartoon before uncovering the window.
  // Profile reads and the player's dynamic import may still be pending.
  const profile = sessionFor(game);
  game.once('ready-to-show', () => {
    if (
      profile.closing === 'open' &&
      !game.isDestroyed() &&
      !game.isMinimized()
    )
      game.show();
  });
  session.protocol.handle('fury', openingReply(game, reply, dialog, profile));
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
