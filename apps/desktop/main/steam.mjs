import { createRequire } from 'node:module';
import { join } from 'node:path';
import { SteamCampaign } from './campaign.mjs';
import { desktopPacks } from './packs.mjs';
import { installedPlayer, isSteamId, steamDirectory } from './profile.mjs';
import { gameOverlay, prepareSteamDisplay } from './steam-display.mjs';

function accountOf(sdk, expected) {
  const status = sdk.getStatus();
  if (!status.initialized || sdk.utils.getAppID() !== expected) return null;
  const id = status.steamId;
  return isSteamId(id) ? id : null;
}

function warning(topic, reason) {
  // Neither the profile location nor the account belongs in reports.
  const name = reason instanceof Error ? ' (' + reason.name + ')' : '';
  process.stderr.write(topic + name + '\n');
}

function safe(callback, warn, topic) {
  try {
    return callback();
  } catch (error) {
    warn(topic, error);
  }
}

function binding(root) {
  const load = createRequire(import.meta.url);
  const entry = join(
    root,
    'steam/node_modules/steamworks-ffi-node/dist/index.js',
  );
  return load(entry).SteamworksSDK.getInstance();
}

class SteamClient {
  #sdk;
  #appId;
  #warn;
  #pump;
  #active = true;
  #checking = false;
  #catalog;
  #stopped = false;
  #cycles = 0;
  #scene;
  #display;
  #lost;
  #topics = new Set();
  constructor(sdk, edition, account, root, version, offline, warn, system) {
    this.#sdk = sdk;
    this.#appId = edition.appId;
    this.#catalog = edition.packs.length > 0;
    this.#warn = (topic, reason) => {
      if (this.#topics.has(topic)) return;
      this.#topics.add(topic);
      warn(topic, reason);
    };
    this.account = account;
    this.bigPicture =
      safe(
        () => sdk.utils.isSteamInBigPictureMode?.() === true,
        this.#warn,
        'Steam keypad unavailable',
      ) === true;
    this.profile = steamDirectory(offline, account);
    const user = () => this.#current();
    this.#scene = new SteamCampaign(sdk, user, this.#warn);
    this.#display = gameOverlay(sdk, edition.overlay, this.#warn);
    this.packs = desktopPacks({
      profile: this.profile,
      account: () => (user() ? account : null),
      apps: sdk.apps,
      root: join(root, 'packs'),
      gameVersion: version,
      catalog: edition.packs,
      baseAppId: edition.appId,
      depotRoot: join(
        root,
        system === 'darwin' ? '../../../..' : '../..',
        'packs',
      ),
    });
  }
  // Only the four physical-pixel edges reach ISteamUtils. There is no text payload.
  keypad(rect) {
    if (!this.bigPicture || rect.length !== 4 || !this.#current()) return;
    if (
      !rect.every(
        (coordinate) =>
          Number.isSafeInteger(coordinate) &&
          coordinate >= 0 &&
          coordinate <= 32768,
      )
    )
      return;
    const [x, y, w, h] = rect;
    if (w === 0 || h === 0) return;
    // EFloatingGamepadTextInputMode.Numeric. The buttons and D-pad stay available if it declines.
    safe(
      () => this.#sdk.utils.showFloatingGamepadTextInput(3, x, y, w, h),
      this.#warn,
      'Steam keypad unavailable',
    );
  }

  #current() {
    if (!this.#active) return false;
    const id = safe(
      () => accountOf(this.#sdk, this.#appId),
      this.#warn,
      'Steam user unavailable',
    );
    if (id === this.account) return true;
    this.#active = false;
    this.packs?.invalidate();
    this.#scene.close();
    clearInterval(this.#pump);
    this.#lost?.();
    return false;
  }
  #refresh(mode) {
    if (!this.#catalog || this.#checking || !this.#active) return;
    this.#checking = true;
    void this.packs
      .refresh(mode)
      .catch((error) => {
        this.packs.invalidate();
        this.#warn('Steam content check failed', error);
      })
      .finally(() => {
        this.#checking = false;
      });
  }
  #sync() {
    if (!this.#current()) return;
    this.#scene.publish();
  }
  #tick() {
    if (!this.#active) return;
    safe(() => this.#sdk.runCallbacks(), this.#warn, 'Steam callback failed');
    if (++this.#cycles % 33 === 0) this.#sync();
    if (this.#cycles % 495 === 0) this.#refresh('licenses');
    if (this.#active)
      safe(
        () => this.#display.present(),
        this.#warn,
        'Steam presentation failed',
      );
  }
  observe(files) {
    const campaign = this.#scene.observe(files);
    const { progress } = this.packs;
    return {
      ...campaign,
      async close() {
        await Promise.all([campaign.close(), progress.close()]);
      },
    };
  }
  activity(scene, level) {
    this.#scene.activity(scene, level);
  }
  attach(game, onCover, accountChanged) {
    this.#lost = accountChanged;
    this.#display.attach(game, (active) => {
      if (!this.#current()) return;
      if (!active) this.#refresh();
      onCover(active);
    });
    game.on('focus', () => {
      this.#sync();
      this.#refresh();
    });
    if (!this.#active) {
      accountChanged();
      return;
    }
    this.#sync();
    this.#refresh();
    if (this.#active) this.#pump = setInterval(() => this.#tick(), 30);
  }
  close() {
    if (this.#stopped) return;
    this.#stopped = true;
    this.#lost = undefined;
    clearInterval(this.#pump);
    safe(
      () => this.#display.close(),
      this.#warn,
      'Steam overlay release failed',
    );
    this.packs.invalidate();
    safe(
      () => this.#scene.close(),
      this.#warn,
      'Steam presence release failed',
    );
    this.#active = false;
    safe(() => this.#sdk.shutdown(), this.#warn, 'Steam shutdown failed');
  }
}

function begin(sdk, edition, root, version, offline, warn, system) {
  const { appId } = edition;
  sdk.setSdkPath(join(root, 'steam/sdk'));
  if (sdk.restartAppIfNecessary(appId)) return { kind: 'restart' };
  try {
    if (!sdk.init({ appId })) throw new Error('Could not start Steam.');
    const account = accountOf(sdk, appId);
    if (!account) throw new Error('Steam account could not be verified.');
    return {
      kind: 'steam',
      client: new SteamClient(
        sdk,
        edition,
        account,
        root,
        version,
        offline,
        warn,
        system,
      ),
    };
  } catch (error) {
    safe(() => sdk.shutdown(), warn, 'Steam shutdown failed');
    throw error;
  }
}

/** Read only the installed edition. No renderer or launch argument can choose a library or change accounts. */
export function openDesktopStore(
  app,
  manifest,
  offline,
  load = binding,
  system = process.platform,
  warn = warning,
) {
  if (!Object.hasOwn(manifest, 'steam')) return { kind: 'offline' };
  if (!installedPlayer(app) || app.commandLine.hasSwitch('user-data-dir'))
    throw new Error('Use the installed Steam player.');
  const edition = manifest.steam;
  if (
    !Number.isInteger(edition?.appId) ||
    edition.appId <= 0 ||
    edition.appId === 480 ||
    edition.appId > 0xffffffff
  )
    throw new Error('Invalid Steam app ID.');
  prepareSteamDisplay(app, system, edition.overlay);
  const root = app.getAppPath();
  try {
    const sdk = load(root);
    return begin(sdk, edition, root, manifest.version, offline, warn, system);
  } catch (error) {
    warn('Steam unavailable', error);
    return { kind: 'unavailable' };
  }
}
