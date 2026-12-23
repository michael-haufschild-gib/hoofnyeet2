import { sourceOrigin } from './origin.mjs';

async function choice(game, dialog, signal, exited) {
  try {
    const answer = await dialog.showMessageBox(game, {
      signal,
      type: 'error',
      message: exited
        ? 'The game stopped unexpectedly.'
        : 'A game file could not be opened.',
      detail: exited
        ? 'Recent changes may be lost. Reload from your last save. Another crash during startup will close the game.'
        : 'Try reloading. If the problem continues, repair the installation.',
      buttons: ['Reload game', 'Quit'],
      defaultId: 0,
      cancelId: 1,
    });
    return answer.response === 0;
  } catch {
    if (!signal.aborted)
      process.stderr.write('Could not offer a game reload. Closing safely.\n');
    return false;
  }
}

// An exit may also reject loadURL or strand an earlier script warning before
// first paint. Retire the entire document before waiting for a decision.
async function recover(game, profile, dialog, exited) {
  if (game.isDestroyed() || profile.closing !== 'open' || profile.prompt)
    return;
  profile.page = {};
  profile.blocked = true;
  profile.ready = false;
  if (profile.replacing) return game.close();
  const prompt = new AbortController();
  profile.prompt = prompt;
  const reload = await choice(game, dialog, prompt.signal, exited);
  if (prompt.signal.aborted || game.isDestroyed()) return;
  profile.prompt = undefined;
  if (reload) return profile.reload(true);
  game.close();
}

async function loadDocument(game, profile, dialog, replacing = false) {
  if (profile.closing !== 'open' || game.isDestroyed()) return;
  profile.blocked = true;
  profile.replacing ||= replacing;
  const page = {};
  profile.page = page;
  try {
    await game.loadURL(sourceOrigin + '/');
  } catch {
    if (page === profile.page && !profile.ready)
      return recover(game, profile, dialog, false);
  }
}

/**
 * Open the installed origin. A manual retry must reach a fresh trusted
 * preload before another renderer failure can offer recovery.
 */
export function openDesktopPlayer(game, profile, dialog, drain) {
  const contents = game.webContents;
  contents.on('render-process-gone', () => {
    if (game.isDestroyed()) return;
    if (profile.closing === 'writing' || profile.closing === 'answering') {
      profile.blocked = true;
      return drain();
    }
    return recover(game, profile, dialog, true);
  });
  contents.on('did-navigate', (_event, url) => {
    if (
      url === sourceOrigin + '/' &&
      profile.closing === 'open' &&
      !profile.prompt
    )
      profile.blocked = false;
  });
  profile.reload = (replacing) =>
    loadDocument(game, profile, dialog, replacing);
  return profile.reload();
}

async function openingScripts(response) {
  const html = await response.clone().text();
  const tags = /<script\b[^>]*\ssrc="(\/assets\/[\w.-]+\.js)"/g;
  return new Set(
    Array.from(html.matchAll(tags), ([, path]) => sourceOrigin + path),
  );
}

async function serveOpening(page, reply, request) {
  const { url, method } = request;
  const response = await reply(request);
  if (method !== 'GET') return response;
  if (url === sourceOrigin + '/' || url === sourceOrigin + '/index.html') {
    page.failure = response.ok ? undefined : 'document';
    page.scripts = response.ok ? await openingScripts(response) : undefined;
  } else if (page.scripts?.delete(url) && !response.ok) {
    page.failure = 'script';
  }
  return response;
}

/** Only the entry's own failed scripts qualify. Lazy imports belong to React. */
export function openingReply(game, reply, dialog, profile) {
  const painted = new Promise((resolve) => game.once('ready-to-show', resolve));
  game.webContents.on('did-finish-load', async () => {
    const { page } = profile;
    page.scripts = undefined;
    const failure = page.failure;
    if (!failure) return;
    page.failure = undefined;
    if (failure === 'script') await painted;
    if (page === profile.page && !profile.ready)
      await recover(game, profile, dialog, false);
  });
  return (request) => serveOpening(profile.page, reply, request);
}
