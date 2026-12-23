import assert from 'node:assert/strict';
import { chmodSync, readFileSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { runtimeRequest } from '../../desktop/cli.mjs';
import { inspectTree, runtimeFingerprint } from '../../desktop/tree.mjs';
import { digest, pretty } from '../../portable/identity.mjs';
import {
  localEvidence,
  recordDigest,
  reviewData,
} from '../release/evidence.mjs';
import { LAUNCHER_ART, desktopLauncherFiles } from '../launcher.mjs';
import { mobileTree } from '../mobile-files.mjs';
import { desktopEvidence, mobileEvidence } from '../release/native.mjs';
import { privateStages } from '../release/review.mjs';
import {
  reviewDesktopSources,
  webInventory,
  webProfile,
} from '../release/players.mjs';
import { reviewWorkspace as workspace } from './release-stage.mjs';

void test('web review finds same-size media drift and observes separate route revisions after a JS change', (t) => {
  const { root, put } = workspace(t);
  const path = '/assets/game-12345678.js';
  put('public/art/a.webp', 'AAA');
  put('dist/art/a.webp', 'AAA');
  put(
    'dist/index.html',
    '<script type="module" crossorigin src="' + path + '"></script>',
  );
  put('dist/assets/rt-12345678.wasm', 'WASM');
  put('dist' + path, 'A');
  const first = webInventory(root);
  assert.equal(first.files, 4);
  put('dist' + path, 'B');
  assert.notEqual(webInventory(root).routeRevision, first.routeRevision);
  put('dist/art/a.webp', 'BBB');
  assert.throws(() => webInventory(root), /Stale web output/);
});

void test('a web trace on the same dirty HEAD remains instrumented and discloses no private names', async (t) => {
  const { root, put } = workspace(t);
  const dir = 'output/bench-fury/web-launch-2026-12-21T11-30-20.105Z-mark/';
  const env = pretty({
    target: 'web',
    revision: 'head',
    dirty: true,
    note: 'secret',
  });
  const build = pretty({ privateFiles: ['sensitive.js'] });
  put(dir + 'environment.json', env);
  put(dir + 'build.json', build);
  assert.deepEqual(webProfile(root, 'head'), {
    kind: 'instrumented',
    sameHead: true,
    dirty: true,
    environment: digest(env),
    inventory: digest(build),
  });
  const bad = () => reviewData(root, 'foreign/environment.json');
  assert.deepEqual(await localEvidence(bad), { status: 'missing-evidence' });
  symlinkSync(join(root, dir), join(root, 'foreign'), 'junction');
  assert.deepEqual(await localEvidence(bad), { status: 'invalid-inventory' });
});

void test('a resealed desktop player still needs the launcher from the checkout', async (t) => {
  const { root, put } = workspace(t);
  put('apps/desktop/main/package.json', '{}');
  put('apps/desktop/main/preload.mjs', 'src');
  put('apps/desktop/main/index.mjs', 'now');
  const source = readFileSync(
    new URL('../../../' + LAUNCHER_ART, import.meta.url),
  );
  put(LAUNCHER_ART, source);
  const files = new Map([
    ['app/package.json', Buffer.from('{}')],
    ['app/preload.cjs', Buffer.from('out')],
    ['app/player.json', Buffer.from('{}')],
    ['app/index.mjs', Buffer.from('now')],
    ...(await desktopLauncherFiles(source)),
  ]);
  const inspect = () => localEvidence(() => reviewDesktopSources(root, files));
  assert.deepEqual(await inspect(), { status: 'observed' });
  const icon = files.get('app/buttercup.ico');
  files.set('app/buttercup.ico', Buffer.from('foreign icon'));
  assert.deepEqual(await inspect(), { status: 'stale-launcher-source' });
  files.set('app/buttercup.ico', icon);
  files.set('app/index.mjs', Buffer.from('old'));
  assert.deepEqual(await inspect(), { status: 'stale-launcher-source' });
});

function windowsStage(t, steam) {
  const { root, put } = workspace(t);
  const target = 'win32-x64';
  const { electron, sha256 } = runtimeRequest(['clean', '--target', target]);
  const home = steam ? 'desktop-steam' : 'desktop-dev';
  const product = steam ? 'Steam rehearsal' : 'development runtime';
  const base = 'output/' + home + '/' + target + '/';
  const app = base + 'runtime/resources/app/';
  const original = { version: '0.0.0', main: 'index.mjs' };
  const seal = recordDigest({ target });
  const parent = recordDigest({ target, digest: seal });
  const player = {
    status: 'observed',
    summary: { player: parent },
    stamp: { electron },
    rows: [
      { file: 'app/index.mjs', digest: digest('start()') },
      { file: 'app/package.json', digest: recordDigest(original) },
    ],
  };
  put(base + 'runtime/version', electron);
  put(base + 'runtime/electron.exe', 'program');
  chmodSync(join(root, base, 'runtime/electron.exe'), 0o755);
  put('output/desktop/app/package.json', pretty(original));
  put(app + 'index.mjs', 'start()');
  put(app + 'package.json', pretty(original));
  async function stamp(id = parent) {
    const tree = await runtimeFingerprint(
      inspectTree(join(root, base, 'runtime')),
    );
    const body = {
      format: 1,
      product: 'Hoof and Yeet private ' + product,
      target,
      electron,
      sha256,
      player: id,
      tree,
    };
    put(base + 'receipt.json', pretty({ ...body, digest: recordDigest(body) }));
    return tree.digest;
  }
  return { root, put, player, target, app, original, stamp, seal };
}

void test('the desktop receipt identifies the whole parent, rejects its inner seal and checks embedded files', async (t) => {
  const { root, put, player, target, app, stamp, seal } = windowsStage(
    t,
    false,
  );
  const inspect = () =>
    localEvidence(() => desktopEvidence(root, target, player));
  const runtime = await stamp();
  assert.equal((await inspect()).runtime, runtime);
  assert.deepEqual(await privateStages({ root }, {}, player), {});
  await stamp(seal);
  assert.deepEqual(await inspect(), { status: 'stale-runtime-parent' });
  await stamp();
  put(app + 'index.mjs', 'other()');
  assert.deepEqual(await inspect(), { status: 'invalid-inventory' });
  await stamp();
  assert.deepEqual(await inspect(), { status: 'stale-runtime-game' });
});

void test('a sealed Steam tree cannot replace the parent launcher or native binding and reveals no IDs', async (t) => {
  const { root, put, player, app, original, stamp, seal } = windowsStage(
    t,
    true,
  );
  const steam = { appId: 87654321, overlay: 'legacy', packs: [] };
  const config = { ...original, version: '1.2.3', steam };
  const review = async (parent) => {
    await stamp(parent);
    return privateStages({ root }, {}, player);
  };
  put(app + 'package.json', pretty(config));
  put(app + 'steam/node_modules/fake.node', 'not a binding');
  assert.deepEqual(await review(seal), {
    steamWindows: { status: 'stale-runtime-parent' },
  });
  assert.deepEqual(await review(), {
    steamWindows: { status: 'stale-steam-binding' },
  });
  put(app + 'package.json', pretty({ ...config, main: 'other.mjs' }));
  put('output/desktop-steam/sensitive/draft', 'ignored');
  assert.deepEqual(await review(), {
    steamWindows: { status: 'stale-steam-launcher' },
    steam: { status: 'invalid-inventory' },
  });
});

void test('a local Android project carries its build number and rejects stale renderer bytes', (t) => {
  const { root, put } = workspace(t);
  put('android/app/build.gradle', 'versionName "0.0.0"\nversionCode 1');
  const prefix = 'android/app/src/main/assets/public/';
  const tree = new Map(
    ['cordova.js', 'cordova_plugins.js'].map((key) => [
      prefix + key,
      digest(''),
    ]),
  );
  const records = [{ path: '/index.html', digest: digest('shell') }];
  const versions = { android: '9.2.0', app: '9.0.2', haptics: '9.0.0' };
  const player = { records, stamp: { versions, capacitor: versions.android } };
  const inspect = () =>
    mobileEvidence({ tree, dir: root, player, sync: {} }, 'android');
  tree.set(prefix + 'index.html', digest('shell'));
  assert.equal(inspect().kind, 'capacitor-source-project');
  assert.equal(inspect().build, '1');
  tree.set(prefix + 'index.html', digest('other'));
  assert.throws(inspect, /Missing or stale/);
});

function mobileStage(t) {
  const { root, put } = workspace(t);
  const base = 'output/mobile-release/';
  const version = '1.2.3';
  const iosBuild = 57;
  const androidVersionCode = 58;
  const iosBundleId = 'org.apple.release';
  const androidApplicationId = 'org.android.release';
  const privacyPolicyUrl = 'https://studio.test/policy';
  const gradle = 'android/app/build.gradle';
  const project = 'ios/App/App.xcodeproj/project.pbxproj';
  const droid = 'android/app/src/main/assets/';
  const apple = 'ios/App/App/';
  const swift = 'ios/App/CapApp-SPM/';
  const plugins = { FuryProfile: { privacyPolicyUrl } };
  put(
    base + gradle,
    'applicationId "' +
      androidApplicationId +
      '"\nversionName "1.2.3"\nversionCode 58',
  );
  put(
    base + project,
    'PRODUCT_BUNDLE_IDENTIFIER = ' +
      iosBundleId +
      ';\nMARKETING_VERSION = 1.2.3;\nCURRENT_PROJECT_VERSION = 57;',
  );
  put(base + 'android/app/src/main/res/values/strings.xml', 'name');
  put(base + swift + 'Package.swift', 'module');
  for (const [path, appId] of [
    [droid, androidApplicationId],
    [apple, iosBundleId],
  ]) {
    put(base + path + 'capacitor.config.json', pretty({ appId, plugins }));
    for (const file of ['cordova.js', 'cordova_plugins.js'])
      put(base + path + 'public/' + file, '');
    put(base + path + 'public/index.html', 'shell');
  }
  const tree = mobileTree(join(root, base));
  const files = recordDigest([...tree]);
  for (const path of tree.keys()) {
    if (!path.endsWith('/') && !path.includes('/public/'))
      tree.set(path, digest('template'));
  }
  tree.set(swift + 'symlinks/capacitor-ios', 'link:../../../sync');
  const player = digest('mobile player');
  const source = { player, files: recordDigest([...tree]), assets: 1 };
  put('output/mobile-native/sync.json', pretty(source));
  const sync = recordDigest(source);
  const settings = recordDigest({
    iosBundleId,
    androidApplicationId,
    version,
    iosBuild,
    androidVersionCode,
    privacyPolicyUrl,
  });
  const body = {
    kind: 'fury-mobile-release/1',
    player,
    sync,
    settings,
    files,
    assets: 1,
  };
  put(base + 'release.json', pretty({ ...body, digest: recordDigest(body) }));
  const records = [{ path: '/index.html', digest: digest('shell') }];
  const capacitor = '9.2.0';
  const versions = {
    android: capacitor,
    ios: capacitor,
    app: '9.1.0',
    haptics: '9.0.0',
  };
  const mobile = {
    status: 'observed',
    dir: join(root, 'output/mobile-native'),
    sync: source,
    tree,
    player: { records, summary: { player }, stamp: { versions, capacitor } },
  };
  return { root, put, mobile, base, sync };
}

void test('prepared mobile projects bind both release builds to the exact sync without publishing private names', async (t) => {
  const { root, put, mobile, base, sync } = mobileStage(t);
  const review = async () =>
    (await privateStages({ root }, {}, undefined, mobile)).mobileRelease;
  const row = await review();
  assert.equal(row.status, 'observed');
  assert.equal(row.kind, 'mobile-release-projects');
  assert.equal(row.syncReceipt, sync);
  assert.deepEqual(
    [row.version, row.iosBuild, row.androidVersionCode],
    ['1.2.3', 57, 58],
  );
  assert.doesNotMatch(
    JSON.stringify(row),
    /studio\.test|org\.apple|org\.android/,
  );
  put(base + 'android/app/src/main/assets/public/index.html', 'wrong');
  assert.deepEqual(await review(), { status: 'stale-mobile-release' });
  put('output/mobile-native/sync.json', 'different');
  assert.deepEqual(await review(), { status: 'stale-release-sync' });
});
