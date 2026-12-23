import { EventEmitter } from 'node:events';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { after } from 'node:test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { steamFiles } from '../main/cloud.mjs';
import { openDesktopStore } from '../main/steam.mjs';

export const primarySteamUser = '76561198012345678';
export const secondSteamUser = '76561198012345679';

/** No Steam client or credentials. Calls exercise the same manager contracts as the packaged main process. */
export function storeFixture(overlay = 'native') {
  const root = mkdtempSync(join(tmpdir(), 'fury-accounts-'));
  after(() => rmSync(root, { recursive: true, force: true }));
  const offline = join(root, 'offline');
  mkdirSync(offline);
  const appId = 654321;
  const history = [];
  const warn = (message) => history.push(['warning', message]);
  const manifest = { version: '1.4.2', steam: { appId, overlay, packs: [] } };
  const app = {
    isPackaged: true,
    isReady: () => false,
    getAppPath: () => '/example/app',
    commandLine: {
      hasSwitch: () => false,
      appendSwitch: (key) => history.push(['switch', key]),
    },
  };
  let overlayClick;
  const data = {
    steamId: primarySteamUser,
    appId,
    available: true,
    active: true,
    online: true,
    overlay: true,
    paints: false,
    restart: false,
    running: false,
    closed: false,
    unlocked: new Map(),
    scores: new Map(),
  };
  const calls = (key, ...args) => {
    history.push([key, ...args]);
    return true;
  };
  const sdk = {
    setSdkPath: (path) => calls('sdk', path),
    restartAppIfNecessary: (id) => {
      calls('restart', id);
      return data.restart;
    },
    init: ({ appId: id }) => {
      calls('init', id);
      data.running = data.active;
      return data.running;
    },
    getStatus: () => ({ initialized: data.running, steamId: data.steamId }),
    shutdown: () => {
      data.closed = true;
      calls('shutdown');
    },
    runCallbacks: () => calls('pump'),
    user: { isLoggedOn: () => data.online },
    apps: {},
    utils: {
      getAppID: () => data.appId,
      isOverlayEnabled: () => data.overlay,
      overlayNeedsPresent: () => data.paints,
    },
    overlay: {
      onGameOverlayActivated: (fn) => {
        overlayClick = fn;
        return () => {
          calls('off');
          overlayClick = undefined;
        };
      },
    },
    isOverlayAvailable: () => data.available,
    addElectronSteamOverlay: (_game, options) =>
      calls('install', options.title),
    richPresence: {
      setRichPresence: (k, v) => calls('presence', k, v),
      clearRichPresence: () => calls('clear'),
    },
    stats: {
      getStatInt: async (name) => ({ name, value: data.scores.get(name) ?? 0 }),
      setStatInt: async (name, value) => {
        data.scores.set(name, value);
        return calls('stat', name, value);
      },
    },
    achievements: {
      getAllAchievements: async () =>
        [...data.unlocked].map(([apiName, unlocked]) => ({
          apiName,
          unlocked,
        })),
      isAchievementUnlocked: async (name) => data.unlocked.get(name) ?? false,
      getAchievementProgressLimitsInt: async (name) => ({
        minProgress: 0,
        maxProgress: { ACH_FIFTY: 50, ACH_CARPAL: 150, ACH_MILLION: 1000000 }[
          name
        ],
      }),
      indicateAchievementProgress: async (name, value, limit) =>
        calls('toast', name, value, limit),
      unlockAchievement: async (name) => {
        data.unlocked.set(name, true);
        return calls('award', name);
      },
    },
  };
  const win = new EventEmitter();
  const contents = Object.assign(new EventEmitter(), {
    mainFrame: { url: 'fury://game/' },
    send: (...row) => calls('send', ...row),
    isCrashed: () => false,
    invalidate: () => calls('repaint'),
  });
  Object.assign(win, {
    webContents: contents,
    isVisible: () => true,
    isMinimized: () => false,
    isDestroyed: () => false,
    hide: () => {
      calls('hide');
      win.emit('hide');
    },
    close: () => calls('close'),
  });
  const ipc = new EventEmitter();
  const handlers = new Map();
  ipc.handle = (key, fn) => handlers.set(key, fn);
  const frame = { sender: contents, senderFrame: contents.mainFrame };
  const activate = (active) => overlayClick?.({ active });
  const events = (key) => history.filter((x) => x[0] === key);
  return {
    app,
    manifest,
    offline,
    history,
    sdk,
    data,
    win,
    ipc,
    frame,
    handlers,
    warn,
    activate,
    events,
    calls,
  };
}

/** Run the installed campaign against a disposable Steam account with real file storage. */
export function steamCampaignFixture(t) {
  const f = storeFixture();
  const { offline } = f;
  const { client } = openDesktopStore(
    f.app,
    f.manifest,
    offline,
    () => f.sdk,
    'darwin',
    f.warn,
  );
  const folder = client.profile;
  const files = client.observe(steamFiles(folder));
  client.attach(
    f.win,
    () => {},
    () => {},
  );
  t.after(async () => {
    await files.close();
    client.close();
  });
  return { ...f, files, folder, client, offline };
}
