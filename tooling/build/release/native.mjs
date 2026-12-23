import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { runtimeRequest } from '../../desktop/cli.mjs';
import { inspectTree, runtimeFingerprint } from '../../desktop/tree.mjs';
import { digest } from '../../portable/identity.mjs';
import { checkSyncedGame, mobileStamp, mobileTree } from '../mobile-files.mjs';
import {
  recordDigest,
  reportedVersion,
  requireEvidence,
  reviewBytes,
  reviewData,
  reviewFolder,
} from './evidence.mjs';

const steamProduct = 'Hoof and Yeet private Steam rehearsal';
const stockProduct = 'Hoof and Yeet private development runtime';

// Every private path comes from a real, nonempty directory in the inspected tree.
function packageFiles(dir, tree, prefix = '') {
  const files = new Map();
  const folders = new Set();
  for (const [name, member] of tree) {
    if (!name.startsWith(prefix)) continue;
    folders.add(name.slice(0, name.lastIndexOf('/')));
    if (member.kind === 'dir') {
      assert.equal(member.mode, 0o755);
      continue;
    }
    assert.equal(member.kind, 'file');
    assert.equal(member.mode, 0o644);
    files.set(name.slice(prefix.length), () => reviewBytes(dir, name));
  }
  for (const [name, member] of tree)
    if (name.startsWith(prefix) && member.kind === 'dir')
      assert.ok(folders.has(name));
  return files;
}

// The private launcher manifest and two Steam trees are verified separately.
function embedded({ dir, tree, prefix }, rows, steam) {
  const files = packageFiles(dir, tree, prefix + 'app/');
  for (const row of rows) {
    if (steam && row.file === 'app/package.json') continue;
    assert.ok(row.file.startsWith('app/'));
    const path = row.file.slice(4);
    requireEvidence(
      digest(files.get(path)()),
      row.digest,
      'stale-runtime-game',
    );
    files.delete(path);
  }
  if (!steam) assert.equal(files.size, 0);
  return files;
}

async function depotTree(base) {
  const dir = reviewFolder(base, 'depots');
  const nodes = inspectTree(dir);
  assert.ok(nodes.size > 0);
  const proof = await runtimeFingerprint(nodes);
  return { files: packageFiles(dir, nodes), proof };
}

function verifyRuntime(tree, prefix) {
  const windows = prefix === 'resources/';
  const executable = windows
    ? 'electron.exe'
    : 'Electron.app/Contents/MacOS/Electron';
  assert.equal(tree.get(executable)?.kind, 'file');
  assert.equal(tree.get(executable).mode, 0o755);
  for (const [path, node] of tree) {
    const name = path.toLowerCase();
    assert.ok(!name.endsWith('/steam_appid.txt') && name !== 'steam_appid.txt');
    if (node.kind === 'link') {
      assert.ok(
        !windows && path.startsWith('Electron.app/Contents/Frameworks/'),
      );
      assert.match(node.link, /^(?:A|Versions\/Current\/[\w ]+)$/);
    }
    if (name.startsWith(prefix.toLowerCase()))
      assert.doesNotMatch(
        name.slice(prefix.length),
        /^(?:default_app|app)\.asar(?:\.unpacked)?$/,
      );
  }
}

async function packageTree(root, target, player, steam) {
  const home = steam ? 'desktop-steam/' : 'desktop-dev/';
  const base = reviewFolder(root, 'output/' + home + target);
  const names = readdirSync(base).sort();
  const separate = steam && names.includes('depots');
  const allowed = ['receipt.json', 'runtime'];
  if (separate) allowed.unshift('depots');
  assert.deepEqual(names, allowed);
  const raw = reviewBytes(base, 'receipt.json');
  const receipt = JSON.parse(raw.toString('utf8'));
  requireEvidence(
    receipt.player,
    player.summary.player,
    'stale-runtime-parent',
  );
  // Read the existing pinned versions without starting the CLI or opening vendor ZIPs.
  const { electron, sha256 } = runtimeRequest(['clean', '--target', target]);
  assert.equal(electron, player.stamp.electron);
  const dir = reviewFolder(base, 'runtime');
  const tree = inspectTree(dir);
  assert.equal(reviewBytes(dir, 'version').toString().trim(), electron);
  const depots = separate ? await depotTree(base) : undefined;
  const proof = {
    format: 1,
    product: steam ? steamProduct : stockProduct,
    target,
    electron,
    sha256,
    player: player.summary.player,
    tree: await runtimeFingerprint(tree),
    ...(depots && { depots: depots.proof }),
  };
  assert.equal(
    digest(raw),
    recordDigest({ ...proof, digest: recordDigest(proof) }),
  );
  const prefix =
    target === 'win32-x64' ? 'resources/' : 'Electron.app/Contents/Resources/';
  verifyRuntime(tree, prefix);
  return { dir, tree, prefix, depots, proof, receipt: digest(raw) };
}

/** Match a private Electron runtime and its game. A current stock sibling adds an independent Steam comparison. */
export async function desktopEvidence(root, target, player, stock) {
  const steam = stock !== undefined;
  const stage = await packageTree(root, target, player, steam);
  const files = embedded(stage, player.rows, steam);
  const summary = {
    ...player.summary,
    kind: steam ? 'private-steam-rehearsal' : 'private-electron-runtime',
    receipt: stage.receipt,
    runtime: stage.proof.tree.digest,
    target,
    electron: stage.proof.electron,
  };
  if (!steam) return summary;
  const { steamInventory } = await import('./steam.mjs');
  const original = reviewBytes(root, 'output/desktop/app/package.json');
  assert.equal(
    digest(original),
    player.rows.find((r) => r.file === 'app/package.json')?.digest,
  );
  return {
    ...summary,
    ...(await steamInventory(stage, original, files, stock)),
  };
}

function templateSource(root) {
  const files = new Map();
  for (const os of ['android', 'ios']) {
    const folder = reviewFolder(root, 'apps/mobile/' + os);
    for (const [name, hash] of mobileTree(folder))
      files.set(os + '/' + name, hash);
  }
  files.set(
    'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png',
    digest(reviewBytes(root, 'assets/source-art/arcade/launcher.png')),
  );
  return files;
}

/** One Capacitor sync produces two source projects and no store binaries. */
export function syncedProjects(root, player) {
  const dir = reviewFolder(root, 'output/mobile-native');
  const sync = mobileStamp(dir);
  requireEvidence(sync.player, player.summary.player, 'stale-sync-parent');
  const source = templateSource(root);
  requireEvidence(
    sync.source,
    recordDigest([...source]),
    'stale-native-templates',
  );
  assert.equal(sync.assets, player.records.length);
  const tree = mobileTree(dir);
  tree.delete('sync.json');
  assert.equal(recordDigest([...tree]), sync.files);
  for (const [path, hash] of source)
    requireEvidence(tree.get(path), hash, 'stale-native-templates');
  return { tree, dir, sync, player };
}

function uniqueValue(text, pattern) {
  const values = new Set([...text.matchAll(pattern)].map((hit) => hit[1]));
  assert.equal(values.size, 1);
  return [...values][0];
}

/** Each platform needs its own embedded assets, version and build number. */
export function mobileEvidence({ dir, player, sync, tree }, os) {
  const ios = os === 'ios';
  const path = ios
    ? 'ios/App/App.xcodeproj/project.pbxproj'
    : 'android/app/build.gradle';
  const source = reviewBytes(dir, path).toString('utf8');
  const version = ios
    ? uniqueValue(source, /MARKETING_VERSION = ([\d.]+);/g)
    : uniqueValue(source, /versionName "([\d.]+)"/g);
  const build = ios
    ? uniqueValue(source, /CURRENT_PROJECT_VERSION = (\d+);/g)
    : uniqueValue(source, /versionCode (\d+)/g);
  checkSyncedGame(
    ios ? 'ios/App/App' : 'android/app/src/main/assets',
    tree,
    player.records,
  );
  const { versions, capacitor } = player.stamp;
  assert.equal(capacitor, versions[os]);
  return {
    ...player.summary,
    kind: 'capacitor-source-project',
    version: reportedVersion(version),
    build,
    capacitor: reportedVersion(capacitor),
    haptics: reportedVersion(versions.haptics),
    appPlugin: reportedVersion(versions.app),
    sync: sync.files,
    templates: sync.source,
  };
}

const swift = 'ios/App/CapApp-SPM/';
const android = 'android/app/src/main/';
const apple = 'ios/App/App/';
const bridge = 'capacitor.config.json';
const gradle = 'android/app/build.gradle';
const project = 'ios/App/App.xcodeproj/project.pbxproj';

function releaseSource(source, candidate) {
  const edits = new Set([
    gradle,
    project,
    android + 'res/values/strings.xml',
    android + 'assets/' + bridge,
    apple + bridge,
    swift + 'Package.swift',
  ]);
  const origin = new Map(source);
  assert.ok(origin.delete(swift + 'symlinks/capacitor-ios'));
  assert.equal(origin.size, candidate.size);
  for (const [path, hash] of origin) {
    if (edits.has(path))
      assert.ok(candidate.get(path) && candidate.get(path) !== hash);
    else requireEvidence(candidate.get(path), hash, 'stale-mobile-release');
  }
}

function releaseSettings(candidate) {
  const { dir } = candidate;
  const ios = mobileEvidence(candidate, 'ios');
  const droid = mobileEvidence(candidate, 'android');
  assert.equal(droid.version, ios.version);
  assert.match(ios.version, /^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}$/);
  assert.notEqual(ios.version, '0.0.0');
  const iosBuild = Number(ios.build);
  const androidVersionCode = Number(droid.build);
  assert.ok(Number.isSafeInteger(iosBuild) && iosBuild > 0);
  assert.ok(androidVersionCode > 0 && androidVersionCode <= 2_100_000_000);
  const version = ios.version;
  const iosConfig = reviewData(dir, apple + bridge);
  const androidConfig = reviewData(dir, android + 'assets/' + bridge);
  const privacyPolicyUrl = iosConfig.plugins.FuryProfile.privacyPolicyUrl;
  assert.equal(
    androidConfig.plugins.FuryProfile.privacyPolicyUrl,
    privacyPolicyUrl,
  );
  assert.match(privacyPolicyUrl, /^https:\/\//);
  const iosBundleId = uniqueValue(
    reviewBytes(dir, project).toString(),
    /PRODUCT_BUNDLE_IDENTIFIER = ([\w.-]+);/g,
  );
  const androidApplicationId = uniqueValue(
    reviewBytes(dir, gradle).toString(),
    /applicationId "([\w.]+)"/g,
  );
  assert.equal(iosBundleId, iosConfig.appId);
  assert.equal(androidApplicationId, androidConfig.appId);
  const pin = {
    iosBundleId,
    androidApplicationId,
    version,
    iosBuild,
    androidVersionCode,
    privacyPolicyUrl,
  };
  return { version, iosBuild, androidVersionCode, settings: recordDigest(pin) };
}

/** Reconstruct the public settings pin from the prepared projects. No private settings file is opened. */
export function mobileReleaseEvidence(root, synced) {
  const dir = reviewFolder(root, 'output/mobile-release');
  const raw = reviewBytes(dir, 'release.json');
  const tree = mobileTree(dir);
  assert.ok(
    tree.has('ios/') && tree.has('android/') && tree.delete('release.json'),
  );
  const sync = digest(reviewBytes(synced.dir, 'sync.json'));
  const player = synced.player.summary.player;
  const stamp = JSON.parse(raw);
  requireEvidence(stamp.player, player, 'stale-release-player');
  requireEvidence(stamp.sync, sync, 'stale-release-sync');
  releaseSource(synced.tree, tree);
  const { version, iosBuild, androidVersionCode, settings } = releaseSettings({
    ...synced,
    dir,
    tree,
  });
  const body = {
    kind: 'fury-mobile-release/1',
    player,
    sync,
    settings,
    files: recordDigest([...tree]),
    assets: synced.sync.assets,
  };
  requireEvidence(
    digest(raw),
    recordDigest({ ...body, digest: recordDigest(body) }),
    'stale-mobile-release',
  );
  return {
    ...synced.player.summary,
    kind: 'mobile-release-projects',
    version,
    iosBuild,
    androidVersionCode,
    syncReceipt: sync,
    receipt: digest(raw),
    projects: body.files,
  };
}
