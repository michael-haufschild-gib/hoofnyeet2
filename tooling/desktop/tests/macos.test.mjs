import assert from 'node:assert/strict';
import { posix } from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { macIdentity } from '../macos.mjs';
import { runtimeFingerprint } from '../tree.mjs';

const identity = {
  bundleId: 'org.example.hooves',
  version: '1.2.3',
  build: '47',
};
const product = 'Hoof and Yeet';
const stock = 'Electron.app/Contents/';
const destination = product + '.app/Contents/';
const suffixes = [
  '',
  ' Helper',
  ' Helper (Plugin)',
  ' Helper (Renderer)',
  ' Helper (GPU)',
];
const framework = 'Frameworks/Electron Framework.framework/';
const native = framework + 'Versions/A/Electron Framework';
const alias = framework + 'Electron Framework';

function add(nodes, path, node) {
  const dir = posix.dirname(path);
  if (dir !== '.' && !nodes.has(dir))
    add(nodes, dir, { kind: 'dir', mode: 0o755 });
  nodes.set(path, node);
}

function file(data, mode = 0o644) {
  const bytes = Buffer.from(data);
  return {
    kind: 'file',
    mode,
    chunks: () => [bytes.subarray(0, 6), bytes.subarray(6)],
  };
}

// Keep the plist boundary distinct from raw JSON on hosts without plutil.
function convert(format, input) {
  if (format === 'xml1') return Buffer.concat([Buffer.from('plist:'), input]);
  assert.equal(format, 'json');
  assert.equal(input.toString('utf8', 0, 6), 'plist:');
  return input.subarray(6);
}

function info(suffix) {
  const props = {
    CFBundlePackageType: 'APPL',
    CFBundleIdentifier: suffix
      ? 'com.github.Electron.helper'
      : 'com.github.Electron',
    CFBundleName: 'Electron' + suffix,
    LSEnvironment: { MallocNanoZone: '0' },
  };
  if (suffix) return { ...props, LSUIElement: true };
  return {
    ...props,
    CFBundleExecutable: 'Electron',
    CFBundleDisplayName: 'Electron',
    CFBundleIconFile: 'electron.icns',
    CFBundleShortVersionString: '45.8.2',
    CFBundleVersion: '45.8.2',
    LSApplicationCategoryType: 'public.app-category.developer-tools',
    LSMinimumSystemVersion: '13.0',
    ElectronAsarIntegrity: {
      'Resources/default_app.asar': {
        algorithm: 'SHA256',
        hash: '0'.repeat(64),
      },
    },
  };
}

function plist(value) {
  return file(convert('xml1', Buffer.from(JSON.stringify(value))));
}

function runtime() {
  const nodes = new Map();
  add(nodes, 'LICENSE', file('runtime notice'));
  for (const suffix of suffixes) {
    const name = 'Electron' + suffix;
    const dir = suffix
      ? stock + 'Frameworks/' + name + '.app/Contents/'
      : stock;
    add(nodes, dir + 'Info.plist', plist(info(suffix)));
    add(nodes, dir + 'MacOS/' + name, file('both slices ' + name, 0o755));
    add(nodes, dir + 'PkgInfo', file('APPL????'));
  }
  add(nodes, stock + native, file('framework', 0o755));
  add(nodes, stock + framework + 'Versions/Current', {
    kind: 'link',
    link: 'A',
  });
  add(nodes, stock + alias, {
    kind: 'link',
    link: 'Versions/Current/Electron Framework',
  });
  add(nodes, stock + 'Resources/electron.icns', file('vendor image'));
  add(nodes, stock + 'Resources/app/package.json', file('external version'));
  add(nodes, stock + 'Resources/app/player/Electron.app.js', file('entry'));
  return nodes;
}

async function bytes(node) {
  const parts = [];
  for await (const part of node.chunks()) parts.push(part);
  return Buffer.concat(parts);
}

async function launcher(size = 1024) {
  const data = Buffer.alloc(size * size * 3);
  data.fill(Buffer.from([255, 0, 0]), 0, data.length / 2);
  data.fill(Buffer.from([0, 0, 255]), data.length / 2);
  return sharp(data, { raw: { width: size, height: size, channels: 3 } })
    .png()
    .toBuffer();
}

async function checkApp(source, output, suffix) {
  const old = 'Electron' + suffix;
  const name = product + suffix;
  const helper = 'Frameworks/';
  const from = suffix ? stock + helper + old + '.app/Contents/' : stock;
  const to = suffix
    ? destination + helper + name + '.app/Contents/'
    : destination;
  assert.equal(
    output.get(to + 'MacOS/' + name),
    source.get(from + 'MacOS/' + old),
  );
  assert.equal(output.get(to + 'PkgInfo'), source.get(from + 'PkgInfo'));
  const data = await bytes(output.get(to + 'Info.plist'));
  const result = JSON.parse(convert('json', data).toString('utf8'));
  assert.equal(result.CFBundleName, product);
  assert.equal(result.CFBundleExecutable, name);
  assert.equal(result.CFBundleDisplayName, name);
  assert.equal(
    result.CFBundleIdentifier,
    suffix ? 'org.example.hooves.helper' : 'org.example.hooves',
  );
  assert.equal(result.CFBundleVersion, '47');
  assert.equal(result.CFBundleShortVersionString, '1.2.3');
  assert.equal(result.CFBundlePackageType, 'APPL');
  assert.deepEqual(result.LSEnvironment, { MallocNanoZone: '0' });
  assert.equal('ElectronAsarIntegrity' in result, false);
  if (suffix) assert.equal(result.LSUIElement, true);
  else {
    assert.equal(result.CFBundleIconFile, 'Buttercup.icns');
    assert.equal(result.LSApplicationCategoryType, 'public.app-category.games');
    assert.equal(result.LSMinimumSystemVersion, '13.0');
  }
}

void test('a five-app Mac projection names every helper while preserving the upstream executable bytes and tree order', async () => {
  const source = runtime();
  const before = await runtimeFingerprint(source);
  const output = await macIdentity(source, identity, await launcher(), convert);
  assert.deepEqual(await runtimeFingerprint(source), before);
  assert.equal(output.size, source.size);
  assert.equal(output.has('Electron.app'), false);
  assert.equal(output.has(destination + 'Resources/electron.icns'), false);
  for (const suffix of suffixes) await checkApp(source, output, suffix);
  const folders = new Set(['.']);
  for (const [path, node] of output) {
    assert.ok(folders.has(posix.dirname(path)), path);
    if (node.kind === 'dir') folders.add(path);
  }
  assert.equal(output.get('LICENSE'), source.get('LICENSE'));
  for (const path of [
    native,
    alias,
    'Resources/app/package.json',
    'Resources/app/player/Electron.app.js',
  ])
    assert.equal(output.get(destination + path), source.get(stock + path));
});

void test('the embedded ICNS preserves the 1024 source bytes and the orientation of every 1x and 2x PNG', async () => {
  const image = await launcher();
  const output = await macIdentity(runtime(), identity, image, convert);
  const icon = await bytes(
    output.get(destination + 'Resources/Buttercup.icns'),
  );
  assert.equal(icon.toString('ascii', 0, 4), 'icns');
  assert.equal(icon.readUInt32BE(4), icon.length);
  const slots = {
    icp4: 16,
    icp5: 32,
    ic07: 128,
    ic08: 256,
    ic09: 512,
    ic11: 32,
    ic12: 64,
    ic13: 256,
    ic14: 512,
    ic10: 1024,
  };
  let at = 8;
  while (at < icon.length) {
    const tag = icon.toString('ascii', at, at + 4);
    const next = at + icon.readUInt32BE(at + 4);
    assert.ok(next > at + 8 && next <= icon.length);
    assert.ok(Object.hasOwn(slots, tag));
    const png = icon.subarray(at + 8, next);
    const decoded = sharp(png);
    const { format, width, height } = await decoded.metadata();
    assert.deepEqual([format, width, height], ['png', slots[tag], slots[tag]]);
    if (tag === 'ic10') assert.deepEqual(png, image);
    const raw = await decoded.raw().toBuffer();
    assert.deepEqual([...raw.subarray(0, 3)], [255, 0, 0]);
    assert.deepEqual([...raw.subarray(-3)], [0, 0, 255]);
    delete slots[tag];
    at = next;
  }
  assert.deepEqual(slots, {});
});

void test('the Mac projection refuses missing, linked or mismatched helper executables and unexpected digest records', async () => {
  const gpu = stock + 'Frameworks/Electron Helper (GPU).app/Contents/';
  const bin = gpu + 'MacOS/Electron Helper (GPU)';
  const image = await launcher();
  const source = runtime();
  const project = () => macIdentity(source, identity, image, convert);
  const original = source.get(bin);
  source.delete(bin);
  await assert.rejects(project(), /Missing Mac file/);
  source.set(bin, { kind: 'link', link: 'A' });
  await assert.rejects(project(), /Missing Mac file/);
  source.set(bin, file('unlaunchable'));
  await assert.rejects(project(), /file mode/);
  source.set(bin, original);
  source.set(gpu + 'Info.plist', plist(info(' Helper (Plugin)')));
  await assert.rejects(project(), /Wrong app role/);
  const demo = info('');
  demo.ElectronAsarIntegrity['Resources/app.asar'] = {};
  source.set(stock + 'Info.plist', plist(demo));
  await assert.rejects(project(), /Unexpected archive integrity/);
});

void test('the Mac projection refuses a name collision, an extra helper or invalid icon input', async () => {
  const source = runtime();
  const image = await launcher();
  const project = () => macIdentity(source, identity, image, convert);
  const collision = stock + 'Resources/buttercup.icns';
  add(source, collision, file('do not replace'));
  await assert.rejects(project(), /Mac name collision/);
  source.delete(collision);
  add(source, stock + 'Frameworks/Extra.app/Info.plist', file('unexpected'));
  await assert.rejects(project(), /Unknown Mac helper/);
  await assert.rejects(
    macIdentity(runtime(), identity, await launcher(128), convert),
    /1024 square launcher/,
  );
});

void test('the Mac projection rejects a plist codec that loses a stock key on round trip', async () => {
  const source = runtime();
  function lossy(format, input) {
    if (format === 'xml1') {
      const changed = JSON.parse(input.toString());
      delete changed.LSMinimumSystemVersion;
      return convert(format, Buffer.from(JSON.stringify(changed)));
    }
    return convert(format, input);
  }
  await assert.rejects(
    macIdentity(source, identity, await launcher(), lossy),
    /Plist did not round trip/,
  );
});
