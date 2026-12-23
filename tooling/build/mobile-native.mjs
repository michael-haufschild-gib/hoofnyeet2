import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  cpSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { digest, pretty } from '../portable/identity.mjs';
import { repo, writeSummary } from '../portable/source.mjs';
import { LAUNCHER_ART } from './launcher.mjs';
import { buildInstalledPlayer } from './installed.mjs';
import { playerBuild } from './player.mjs';
import { checkMobileSettings } from './mobile.mjs';
import {
  checkMobileLinks,
  checkSyncedGame,
  mobileStamp,
  mobileTree,
} from './mobile-files.mjs';

const home = join(repo, 'apps/mobile');
const out = join(repo, 'output');
const projects = join(out, 'mobile-native');
const backup = join(out, '.mobile-saved');
const launcher = join(repo, LAUNCHER_ART);
const native = ['android', 'ios'];
const apple = 'ios/App/App';
const droid = 'android/app/src/main';
const appleIcon =
  apple + '/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png';
const droidIcon = droid + '/res/drawable-nodpi';
const assets = droid + '/assets';
const receipt = 'sync.json';
const json = (path) => JSON.parse(readFileSync(path, 'utf8'));
const present = (path) =>
  lstatSync(path, { throwIfNoEntry: false }) !== undefined;

function authored() {
  const tree = new Map();
  for (const os of native) {
    for (const [name, hash] of mobileTree(join(home, os)))
      tree.set(os + '/' + name, hash);
  }
  assert.equal(
    tree.get('android/gradle/wrapper/gradle-wrapper.jar'),
    '3b8a25775a69158b5ad2b1d17a80a88dc7b40a352a73eb27d06c612a7ce68e98',
    'Unexpected Gradle 9.8.2 wrapper',
  );
  tree.set(appleIcon, digest(readFileSync(launcher)));
  return tree;
}

function settings() {
  const result = json(join(home, 'capacitor.config.json'));
  checkMobileSettings(result);
  return result;
}

async function art() {
  const source = sharp(launcher);
  const { width, height, hasAlpha } = await source.metadata();
  assert.deepEqual([width, height, hasAlpha], [1024, 1024, false]);
  copyFileSync(launcher, join(projects, appleIcon));
  mkdirSync(join(projects, droidIcon));
  await source
    .resize(432)
    .png()
    .toFile(join(projects, droidIcon, 'buttercup.png'));
}

function sync() {
  const bin = join(home, 'node_modules/@capacitor/cli/bin/capacitor');
  for (const os of native) {
    execFileSync(process.execPath, [bin, 'sync', os], {
      cwd: home,
      stdio: 'inherit',
      env: { ...process.env, CAP_TELEMETRY_DISABLED: '1' },
    });
  }
}

function verifyPlugins() {
  const config = settings();
  const names = ['AppPlugin', 'HapticsPlugin'];
  const ios = json(join(projects, apple, 'capacitor.config.json'));
  assert.deepEqual(ios, { ...config, packageClassList: names });
  assert.deepEqual(
    json(join(projects, assets, 'capacitor.config.json')),
    config,
  );
  const plugins = json(join(projects, assets, 'capacitor.plugins.json'));
  assert.deepEqual(
    plugins,
    ['app', 'haptics'].map((slug, i) => ({
      pkg: '@capacitor/' + slug,
      classpath: 'com.capacitorjs.plugins.' + slug + '.' + names[i],
    })),
  );
}

function check(tree, source) {
  assert.deepEqual(
    authored(),
    source,
    'Native templates changed while copying',
  );
  for (const [path, d] of source)
    assert.equal(tree.get(path), d, 'Stale native file ' + path);
  assert.ok(tree.has('ios/App/CapApp-SPM/symlinks/capacitor-ios'));
  assert.ok(tree.has('android/app/capacitor.build.gradle'));
  verifyPlugins();
  checkMobileLinks(projects, join(home, 'node_modules/@capacitor'));
  const { files, target } = json(join(out, 'mobile/app/player.json'));
  assert.equal(target, 'mobile');
  for (const path of [assets, apple]) checkSyncedGame(path, tree, files);
  const player = readFileSync(join(out, 'mobile/receipt.json'));
  return {
    kind: 'fury-mobile/1',
    player: digest(player),
    source: digest(pretty([...source])),
    files: digest(pretty([...tree])),
    assets: files.length,
  };
}

async function create() {
  const source = authored();
  settings();
  mkdirSync(projects);
  try {
    for (const os of native)
      cpSync(join(home, os), join(projects, os), { recursive: true });
    await art();
    sync();
    const details = check(mobileTree(projects), source);
    writeFileSync(join(projects, receipt), pretty(details), { flag: 'wx' });
    return mobileStamp(projects);
  } catch (error) {
    rmSync(projects, { recursive: true });
    throw error;
  }
}

function current() {
  const owned = mobileStamp(projects);
  const tree = mobileTree(projects);
  tree.delete(receipt);
  assert.deepEqual(
    owned,
    check(tree, authored()),
    'Previous mobile sync is stale.',
  );
  return owned;
}

async function replace() {
  assert.ok(
    !present(backup),
    'Recover the previous mobile workspace before syncing',
  );
  if (!present(projects)) return create();
  const prior = mobileStamp(projects);
  renameSync(projects, backup);
  let fresh;
  try {
    assert.deepEqual(mobileStamp(backup), prior);
    fresh = await create();
  } catch (error) {
    if (!present(projects)) renameSync(backup, projects);
    throw error;
  }
  assert.deepEqual(mobileStamp(backup), prior);
  rmSync(backup, { recursive: true });
  return fresh;
}

async function run(args) {
  const [action = 'sync'] = args;
  assert.ok(
    args.length <= 1 && ['sync', 'audit', 'clean'].includes(action),
    'Choose sync, audit or clean',
  );
  if (!present(out)) mkdirSync(out);
  assert.ok(lstatSync(out).isDirectory(), 'Unsafe output root');
  const lock = join(out, '.mobile-lock');
  mkdirSync(lock);
  try {
    if (action === 'clean') {
      if (present(projects)) {
        mobileStamp(projects);
        rmSync(projects, { recursive: true });
      }
      return;
    }
    const config = playerBuild(['--target', 'mobile']);
    const audit = action === 'audit';
    await buildInstalledPlayer('mobile', config, audit);
    const details = audit ? current() : await replace();
    writeSummary(
      '%s both native projects at output/mobile-native (%d verified game files each).',
      audit ? 'Verified' : 'Synced',
      details.assets,
    );
  } finally {
    rmdirSync(lock);
  }
}
if (import.meta.main) await run(process.argv.slice(2));
