import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve, sep } from 'node:path';

const token = 'Hoof and Yeet desktop rehearsal 1\n';

function directory(path) {
  if (!existsSync(path)) mkdirSync(path, { mode: 0o700 });
  if (!lstatSync(path).isDirectory())
    throw new Error('Unsafe profile directory.');
  return path;
}

function location(path) {
  const absolute = resolve(path);
  return join(
    realpathSync(dirname(absolute)),
    basename(absolute),
  ).toLowerCase();
}

function rehearsal(path, installed) {
  const reserved = location(installed);
  if (
    !isAbsolute(path) ||
    location(path) === reserved ||
    location(path).startsWith(reserved + sep)
  )
    throw new Error('Use a separate absolute --user-data-dir for rehearsals.');
  const home = directory(path);
  const marker = join(home, '.fury-rehearsal');
  if (readdirSync(home).length === 0)
    writeFileSync(marker, token, { flag: 'wx', mode: 0o600 });
  if (!lstatSync(marker).isFile() || readFileSync(marker, 'utf8') !== token)
    throw new Error('A rehearsal requires its own profile.');
  return home;
}

/** Stock executables use their original name even when the game lives inside the runtime. */
export function installedPlayer(app, runtime = process) {
  if (runtime.defaultApp === true) return false;
  if (app.isPackaged) return true;
  const root = runtime.resourcesPath;
  if (typeof root !== 'string' || !isAbsolute(root)) return false;
  const expected = join(root, 'app');
  return (
    app.getAppPath() === expected &&
    lstatSync(expected, { throwIfNoEntry: false })?.isDirectory() === true
  );
}

/** Select Chromium and save directories before the single-instance lock or any session. */
export function offlineDirectory(app, runtime = process) {
  // Renaming the app or launching it under stock Electron cannot move progress.
  const installed = join(app.getPath('appData'), 'Hoof and Yeet');
  const override = app.commandLine.hasSwitch('user-data-dir');
  if (!override && !installedPlayer(app, runtime))
    throw new Error(
      'Developer launches require --user-data-dir for an isolated profile.',
    );
  const home = override
    ? rehearsal(app.commandLine.getSwitchValue('user-data-dir'), installed)
    : directory(installed);
  app.setPath('userData', home);
  app.setPath('sessionData', directory(join(home, 'runtime')));
  const profiles = directory(join(home, 'profiles'));
  return directory(join(profiles, 'offline'));
}

/** SteamID64 crosses the binding as a decimal string. Never round it through Number. */
export function isSteamId(id) {
  return (
    typeof id === 'string' &&
    /^[1-9]\d{15,19}$/.test(id) &&
    BigInt(id) <= 0xffffffffffffffffn
  );
}

/** Only the verified principal can select a sibling of the offline profile. */
export function steamDirectory(offline, id) {
  if (!isSteamId(id)) throw new Error('Invalid Steam account.');
  const steam = directory(join(dirname(offline), 'steam'));
  return directory(join(steam, id));
}
