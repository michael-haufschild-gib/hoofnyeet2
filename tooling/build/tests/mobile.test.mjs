import assert from 'node:assert/strict';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { data } from '../../portable/source.mjs';
import { digest, pretty } from '../../portable/identity.mjs';
import {
  checkMobileLinks,
  checkSyncedGame,
  mobileStamp,
  mobileTree,
} from '../mobile-files.mjs';
import { checkMobileSettings } from '../mobile.mjs';

function native(t) {
  const dir = mkdtempSync(join(tmpdir(), 'fury device '));
  t.after(() => rmSync(dir, { recursive: true }));
  return dir;
}

void test('release settings admit only the bundled game on the two local origins and disable debugging', () => {
  const settings = data('apps/mobile/capacitor.config.json');
  checkMobileSettings(settings);
  for (const [section, key, value] of [
    ['server', 'url', 'https://example.org'],
    ['server', 'allowNavigation', ['*']],
    ['android', 'webContentsDebuggingEnabled', true],
    ['android', 'allowMixedContent', true],
    ['ios', 'path', '../../apps/mobile/ios'],
    ['ios', 'contentInset', 'automatic'],
    ['plugins', 'CapacitorHttp', { enabled: true }],
  ]) {
    const config = structuredClone(settings);
    config[section][key] = value;
    assert.throws(() => checkMobileSettings(config), assert.AssertionError);
  }
  for (const patch of [{ appId: 'external' }, { webDir: '../../dist' }])
    assert.throws(
      () => checkMobileSettings({ ...settings, ...patch }),
      assert.AssertionError,
    );
});

void test('the native web copy rejects a missing song, a stale shader, a nonempty shim and extra scripts', () => {
  const prefix = 'app/assets/public/';
  const files = ['/theme.mp3', '/scene.js', '/rapier.wasm'].map((path) => ({
    path,
    digest: digest(path),
  }));
  const tree = new Map(files.map((f) => [prefix + f.path.slice(1), f.digest]));
  tree.set(prefix + 'cordova.js', digest(''));
  tree.set(prefix + 'cordova_plugins.js', digest(''));
  const check = (m) => checkSyncedGame('app/assets', m, files);
  check(tree);
  const stale = new Map(tree);
  stale.delete(prefix + 'theme.mp3');
  assert.throws(() => check(stale), /theme.mp3/);
  for (const name of [
    'scene.js',
    'cordova.js',
    'unexpected.js',
    'receipt.json',
  ]) {
    const edited = new Map(tree).set(prefix + name, digest('old'));
    assert.throws(() => check(edited), assert.AssertionError);
  }
});

void test('mobile sync refuses to replace an unowned workspace and detects native edits after a successful copy', (t) => {
  const dir = native(t);
  const entry = join(dir, 'Activity.java');
  writeFileSync(entry, 'class Activity {}');
  assert.throws(() => mobileStamp(dir), /Unknown mobile workspace/);
  const proof = {
    kind: 'fury-mobile/1',
    files: digest(pretty([...mobileTree(dir)])),
  };
  writeFileSync(join(dir, 'sync.json'), pretty(proof));
  assert.deepEqual(mobileStamp(dir), proof);
  writeFileSync(entry, 'class Activity { int local; }');
  assert.throws(() => mobileStamp(dir), /workspace changed/);
});

void test('native templates reject signing material, local settings and links outside the application', (t) => {
  const dir = native(t);
  for (const path of ['local.properties', 'signing.jks', '.env.local']) {
    writeFileSync(join(dir, path), 'not an application file');
    assert.throws(() => mobileTree(dir), assert.AssertionError);
    rmSync(join(dir, path));
  }
  symlinkSync(dir, join(dir, 'shortcut'), 'junction');
  assert.throws(() => mobileTree(dir), /Foreign native symlink/);
});

function nativeGraph(t) {
  const dir = native(t);
  const file = (name, body) => {
    const path = join(dir, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, body);
  };
  const gradle = ['android', 'app', 'haptics']
    .map((name) => {
      const dest =
        'modules/' + name + (name === 'android' ? '/capacitor' : '/android');
      file(dest + '/build.gradle', '');
      return (
        "project(':capacitor-" +
        name +
        "').projectDir = new File('../" +
        dest +
        "')"
      );
    })
    .join('\n');
  const swift = (name, path) =>
    '.package(name: "' + name + '", path: "' + path + '")';
  const platform = 'capacitor-ios';
  const shared = 'ios/App/CapApp-SPM';
  file('android/capacitor.settings.gradle', gradle);
  file('modules/ios/Package.swift', '');
  file(
    shared + '/Package.swift',
    [
      swift(platform, 'symlinks/' + platform),
      swift('CapacitorApp', '../../../modules/app'),
      swift('CapacitorHaptics', '../../../modules/haptics'),
    ].join(',\n'),
  );
  const path = shared + '/symlinks/' + platform;
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  symlinkSync(join(dir, 'modules/ios'), join(dir, path), 'junction');
  for (const id of ['app', 'haptics'])
    file('modules/' + id + '/Package.swift', swift(platform, '../../' + path));
  return {
    dir,
    file,
    check: () => checkMobileLinks(dir, join(dir, 'modules')),
    gradle,
  };
}

void test('native assembly rejects a Gradle project resolving to a different installed plugin', (t) => {
  const { check, file, gradle } = nativeGraph(t);
  check();
  file(
    'android/capacitor.settings.gradle',
    gradle.replace('modules/app', 'modules/haptics'),
  );
  assert.throws(check, /capacitor-app/);
});

void test('native assembly rejects a stale Swift dependency after reinstall and a changed local bridge', (t) => {
  const { check, file, dir } = nativeGraph(t);
  check();
  const path = 'modules/app/Package.swift';
  const original = readFileSync(join(dir, path), 'utf8');
  file(path, '.package(url: "https://example.org/ios", from: "9.0.0")');
  assert.throws(check, /CapacitorApp/);
  file(path, original);
  rmSync(join(dir, 'modules/ios/Package.swift'));
  assert.throws(check, /Package.swift/);
});
