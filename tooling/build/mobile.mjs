import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { repo } from '../portable/source.mjs';

const home = join(repo, 'apps/mobile');
const read = (path) => JSON.parse(readFileSync(join(home, path), 'utf8'));

/** Only local origins may carry the profile bridge. Reject a development live-reload URL at build time. */
export function checkMobileSettings(config) {
  assert.equal(
    resolve(home, config.webDir),
    join(repo, 'output/mobile/app/player'),
    'Unexpected mobile web root',
  );
  assert.equal(
    config.appId,
    'invalid.kiln.fury.offline',
    'Expected the private application ID',
  );
  assert.equal(config.loggingBehavior, 'none', 'Disable device bridge logs');
  assert.deepEqual(config.server, {
    hostname: 'localhost',
    iosScheme: 'capacitor',
    androidScheme: 'https',
    errorPath: 'unavailable.html',
  });
  for (const os of ['android', 'ios']) {
    const device = config[os];
    assert.equal(
      device.path,
      '../../output/mobile-native/' + os,
      'Unexpected native project',
    );
    assert.equal(device.allowNavigation, undefined);
    assert.equal(device.webDir, undefined);
    assert.equal(device.loggingBehavior, undefined);
    assert.equal(device.webContentsDebuggingEnabled, false);
    assert.equal(device.server, undefined);
  }
  assert.equal(config.android.minWebViewVersion, 111);
  assert.equal(config.android.allowMixedContent, false);
  assert.equal(config.ios.contentInset, 'never');
  assert.deepEqual(config.plugins, {
    SystemBars: {
      insetsHandling: 'native',
      initialViewportFitValueHint: 'cover',
    },
  });
}

function runtimeVersions() {
  const versions = {};
  for (const pkg of ['core', 'cli', 'ios', 'android', 'app', 'haptics']) {
    const manifest = read('node_modules/@capacitor/' + pkg + '/package.json');
    assert.equal(manifest.name, '@capacitor/' + pkg);
    assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
    versions[pkg] = manifest.version;
  }
  for (const pkg of ['cli', 'ios', 'android'])
    assert.equal(versions[pkg], versions.core);
  return versions;
}

/** The same Vite output goes into both private projects, without exposing the build receipt. */
export function mobileHost(files, records) {
  const config = read('capacitor.config.json');
  checkMobileSettings(config);
  const versions = runtimeVersions();
  const html = files.get('app/player/index.html').toString('utf8');
  assert.doesNotMatch(html, /Play free|https?:\/\/|__kiln|__fury/);
  assert.ok(files.has('app/player/' + config.server.errorPath));
  for (const { path, url } of records) {
    assert.ok(url === path || url.startsWith(path + '?v='));
    assert.ok(path.startsWith('/') && !path.includes('..'));
    for (const scheme of ['https:', 'capacitor:']) {
      const request = new URL(url, scheme + '//localhost/');
      assert.equal(request.host, 'localhost');
      assert.equal(request.protocol, scheme);
      assert.equal(request.pathname, path);
    }
  }
  return { capacitor: versions.core, versions, appId: config.appId };
}
