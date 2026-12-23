import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { posix } from 'node:path';
import sharp from 'sharp';

const product = 'Hoof and Yeet';
const app = 'Electron.app';
const frameworks = app + '/Contents/Frameworks';
const icon = app + '/Contents/Resources/electron.icns';
const badge = 'Buttercup.icns';

// The same source pixels can serve different point sizes on Retina screens.
const sizes = [
  [16, 'icp4'],
  [32, 'icp5', 'ic11'],
  [64, 'ic12'],
  [128, 'ic07'],
  [256, 'ic08', 'ic13'],
  [512, 'ic09', 'ic14'],
  [1024, 'ic10'],
];

function block(tag, data) {
  const header = Buffer.alloc(8);
  header.write(tag, 'ascii');
  header.writeUInt32BE(data.length + 8, 4);
  return Buffer.concat([header, data]);
}

async function buttercup(launcher) {
  assert.ok(Buffer.isBuffer(launcher), 'Expected launcher bytes');
  const original = sharp(launcher, { limitInputPixels: 1024 * 1024 });
  const meta = await original.metadata();
  assert.deepEqual(
    [meta.format, meta.width, meta.height, meta.pages ?? 1],
    ['png', 1024, 1024, 1],
    'Expected a single 1024 square launcher PNG',
  );
  const entries = [];
  for (const [px, ...tags] of sizes) {
    const pixels =
      px === 1024
        ? launcher
        : await original.clone().resize(px, px).png().toBuffer();
    for (const tag of tags) entries.push(block(tag, pixels));
  }
  return block('icns', Buffer.concat(entries));
}

function plutil(format, input) {
  assert.equal(process.platform, 'darwin', 'Mac identity needs macOS');
  return execFileSync('/usr/bin/plutil', ['-convert', format, '-o', '-', '-'], {
    input,
  });
}

async function readInfo(node, convert) {
  const parts = [];
  let size = 0;
  for await (const part of node.chunks()) {
    size += part.length;
    assert.ok(size <= 65536, 'Unexpected Electron plist size');
    parts.push(part);
  }
  return JSON.parse(convert('json', Buffer.concat(parts)).toString('utf8'));
}

function primary(info) {
  assert.equal(info.CFBundleExecutable, 'Electron');
  assert.equal(info.CFBundleIconFile, 'electron.icns');
  // The stock digest belongs solely to the example removed by runtimeLayout.
  assert.deepEqual(
    Object.keys(info.ElectronAsarIntegrity ?? {}),
    ['Resources/default_app.asar'],
    'Unexpected archive integrity records',
  );
  delete info.ElectronAsarIntegrity;
  info.CFBundleIconFile = badge;
  info.LSApplicationCategoryType = 'public.app-category.games';
}

async function brandedInfo(node, suffix, settings, convert) {
  const info = await readInfo(node, convert);
  const id = suffix ? '.helper' : '';
  assert.equal(info.CFBundlePackageType, 'APPL');
  assert.equal(info.CFBundleName, 'Electron' + suffix, 'Wrong app role');
  assert.equal(info.CFBundleIdentifier, 'com.github.Electron' + id);
  if (suffix) {
    assert.equal(info.LSUIElement, true);
    assert.equal(Object.hasOwn(info, 'ElectronAsarIntegrity'), false);
  } else primary(info);
  // Electron looks up all four helpers from the outer CFBundleName.
  const updated = {
    ...info,
    CFBundleName: product,
    CFBundleDisplayName: product + suffix,
    CFBundleExecutable: product + suffix,
    CFBundleIdentifier: settings.bundleId + id,
    CFBundleShortVersionString: settings.version,
    CFBundleVersion: settings.build,
  };
  const bytes = convert('xml1', Buffer.from(JSON.stringify(updated)));
  assert.deepEqual(
    JSON.parse(convert('json', bytes).toString('utf8')),
    updated,
    'Plist did not round trip',
  );
  return bytes;
}

function file(nodes, name, mode = 0o644) {
  const entry = nodes.get(name);
  assert.equal(entry?.kind, 'file', 'Missing Mac file ' + name);
  assert.equal(entry.mode, mode, 'Unexpected Mac file mode ' + name);
  return entry;
}

// Rename only the exact five bundles, their launchers and the icon. Internal
// framework paths and relative links belong to the untouched Mach-O files.
function project(nodes, names, replacements) {
  const dirs = new Map([['.', '']]);
  const result = new Map();
  const seen = new Set();
  for (const [from, node] of nodes) {
    const parent = posix.dirname(from);
    const base = dirs.get(parent);
    assert.ok(base !== undefined, 'Missing parent before ' + from);
    if (parent === frameworks && from.endsWith('.app'))
      assert.ok(names.has(from), 'Unknown Mac helper ' + from);
    const name = base + (names.get(from) ?? posix.basename(from));
    const folded = name.toLowerCase();
    assert.ok(!seen.has(folded), 'Mac name collision ' + name);
    seen.add(folded);
    if (node.kind === 'dir') dirs.set(from, name + '/');
    const bytes = replacements.get(from);
    result.set(name, bytes ? { ...node, chunks: () => [bytes] } : node);
  }
  return result;
}

/** Project an audited universal runtime into a fresh pre-sign tree. Only plist conversion needs macOS. */
export async function macIdentity(nodes, settings, launcher, convert = plutil) {
  const names = new Map([[icon, badge]]);
  const replacements = new Map();
  file(nodes, icon);
  for (const suffix of [
    '',
    ' Helper',
    ' Helper (GPU)',
    ' Helper (Plugin)',
    ' Helper (Renderer)',
  ]) {
    const old = 'Electron' + suffix;
    const root = suffix ? frameworks + '/' + old + '.app' : app;
    const exe = root + '/Contents/MacOS/' + old;
    const plist = root + '/Contents/Info.plist';
    file(nodes, exe, 0o755);
    names.set(root, product + suffix + '.app');
    names.set(exe, product + suffix);
    replacements.set(
      plist,
      await brandedInfo(file(nodes, plist), suffix, settings, convert),
    );
  }
  replacements.set(icon, await buttercup(launcher));
  return project(nodes, names, replacements);
}
