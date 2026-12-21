import assert from 'node:assert/strict';
import {
  lstatSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { digest, pretty } from '../portable/identity.mjs';
import { compareText, repo } from '../portable/source.mjs';

const spm = 'ios/App/CapApp-SPM/symlinks/capacitor-ios';
const forbidden =
  /(?:^|\/)(?:\.env.*|node_modules|\.gradle|local\.properties|xcuserdata|\.idea|build|DerivedData|.*\.(?:jks|keystore|p12|mobileprovision|pem))$/i;

function record(path, name, stat) {
  if (stat.isSymbolicLink()) {
    assert.equal(name, spm, 'Foreign native symlink');
    const target = readlinkSync(path);
    assert.match(target, /^\.\.\//);
    assert.equal(
      resolve(dirname(path), target),
      join(repo, 'apps/mobile/node_modules/@capacitor/ios'),
    );
    return 'link:' + target;
  }
  assert.ok(stat.isFile() && stat.nlink === 1, 'Unsafe native file ' + name);
  assert.doesNotMatch(name, forbidden);
  return digest(readFileSync(path));
}

function visit(directory, base, map) {
  const names = readdirSync(directory).sort(compareText);
  for (const item of names) {
    const name = base ? base + '/' + item : item;
    const path = join(directory, item);
    const stat = lstatSync(path);
    if (stat.isDirectory()) {
      assert.doesNotMatch(name, forbidden);
      map.set(name + '/', null);
      visit(path, name, map);
    } else map.set(name, record(path, name, stat));
  }
}

/** Preserve directory entries too. An edited SDK workspace is never a disposable sync. */
export function mobileTree(root) {
  assert.ok(lstatSync(root).isDirectory(), 'Unsafe native root');
  const map = new Map();
  visit(root, '', map);
  return map;
}

/** Refuse a changed or unowned native directory before either cleanup or replacement. */
export function mobileStamp(root) {
  const tree = mobileTree(root);
  assert.ok(tree.has('sync.json'), 'Unknown mobile workspace');
  tree.delete('sync.json');
  const stored = JSON.parse(readFileSync(join(root, 'sync.json'), 'utf8'));
  assert.equal(stored.kind, 'fury-mobile/1');
  assert.equal(
    stored.files,
    digest(pretty([...tree])),
    'Native workspace changed. Preserve local edits before syncing.',
  );
  return stored;
}

/** The bridge injects two empty historical scripts. Everything else must match the player byte for byte. */
export function checkSyncedGame(root, tree, files) {
  const prefix = root + '/public/';
  const found = new Map(
    [...tree]
      .filter(([p, d]) => d && p.startsWith(prefix))
      .map(([p, d]) => [p.slice(prefix.length), d]),
  );
  for (const name of ['cordova.js', 'cordova_plugins.js']) {
    assert.equal(found.get(name), digest(''), 'Expected empty ' + name);
    found.delete(name);
  }
  for (const file of files) {
    const name = file.path.slice(1);
    assert.equal(found.get(name), file.digest, 'Missing or stale ' + name);
    found.delete(name);
  }
  assert.equal(found.size, 0, 'Unexpected native player file');
}

// A sync receipt covers the generated workspace. Reinstalling node_modules
// can independently redirect or remove the Swift and Gradle projects it names.
function localModules(dir, manifest, pattern, owner) {
  const body = readFileSync(join(dir, manifest), 'utf8');
  const links = new Map();
  for (const [, name, path] of body.matchAll(pattern)) {
    assert.ok(!links.has(name), 'Duplicate project ' + name + ' in ' + owner);
    links.set(name, realpathSync(resolve(dir, path)));
  }
  assert.ok(
    links.size,
    'Missing local dependencies of ' + owner + '. Run pnpm build:mobile.',
  );
  return links;
}

function swiftPackages(dir, name) {
  return localModules(
    dir,
    'Package.swift',
    /\.package\(name: "([^"]+)", path: "([^"]+)"\)/g,
    name,
  );
}

/** Gradle, the app and both Swift plugins must resolve to the same installation. */
export function checkMobileLinks(root, modules) {
  const android = localModules(
    join(root, 'android'),
    'capacitor.settings.gradle',
    /project\(':(.+?)'\)\.projectDir = new File\('([^']+)'\)/g,
    'Android',
  );
  const ios = swiftPackages(join(root, 'ios/App/CapApp-SPM'), 'CapApp-SPM');
  assert.equal(android.size, 3);
  assert.equal(ios.size, 3);
  const cap = realpathSync(join(modules, 'ios'));
  assert.equal(ios.get('capacitor-ios'), cap, 'Stale iOS bridge');
  assert.ok(lstatSync(join(cap, 'Package.swift')).isFile());
  for (const id of ['android', 'app', 'haptics']) {
    const path = realpathSync(join(modules, id));
    const project = join(path, id === 'android' ? 'capacitor' : 'android');
    const key = 'capacitor-' + id;
    assert.equal(android.get(key), project, 'Stale ' + key + ' path');
    assert.ok(lstatSync(join(project, 'build.gradle')).isFile());
    if (id === 'android') continue;
    const target = id === 'app' ? 'CapacitorApp' : 'CapacitorHaptics';
    assert.equal(ios.get(target), path, 'Stale ' + target + ' path');
    const links = swiftPackages(path, target);
    assert.equal(links.size, 1);
    assert.equal(links.get('capacitor-ios'), cap, 'Stale bridge in ' + target);
  }
}
