import assert from 'node:assert/strict';
import { lstatSync, readFileSync } from 'node:fs';
import { basename, isAbsolute } from 'node:path';
import { digest, pretty } from '../../portable/identity.mjs';
import { stagePacks } from './packs.mjs';
import { storeModules } from './modules.mjs';

function localFile(path, limit) {
  assert.ok(
    typeof path === 'string' && isAbsolute(path),
    'Provide the absolute release input path.',
  );
  const stat = lstatSync(path);
  assert.ok(
    stat.isFile() && stat.nlink === 1 && stat.size > 0 && stat.size <= limit,
    'Expected private release input.',
  );
  return readFileSync(path);
}

function win64(bytes) {
  assert.ok(
    bytes.length >= 128 && bytes.readUInt16LE(0) === 0x5a4d,
    'Expected Windows library',
  );
  const at = bytes.readUInt32LE(60);
  assert.ok(
    at >= 64 && at + 26 <= bytes.length && bytes.readUInt32LE(at) === 0x4550,
    'Expected PE header',
  );
  assert.equal(bytes.readUInt16LE(at + 4), 0x8664, 'Expected x64');
  assert.ok((bytes.readUInt16LE(at + 22) & 0x2000) !== 0, 'Expected DLL');
  assert.equal(bytes.readUInt16LE(at + 24), 0x20b, 'Expected PE32+');
}

function mac(bytes) {
  assert.ok(
    bytes.length >= 48 && bytes.readUInt32BE(0) === 0xcafebabe,
    'Expected universal library',
  );
  assert.equal(bytes.readUInt32BE(4), 2, 'Expected two architectures');
  const cpus = new Set([0x01000007, 0x0100000c]);
  const ranges = [];
  for (const at of [8, 28]) {
    const cpu = bytes.readUInt32BE(at);
    const start = bytes.readUInt32BE(at + 8);
    const size = bytes.readUInt32BE(at + 12);
    assert.ok(
      cpus.delete(cpu) &&
        start >= 48 &&
        size >= 32 &&
        start + size <= bytes.length,
      'Invalid Mach-O slice',
    );
    assert.equal(
      bytes.readUInt32LE(start),
      0xfeedfacf,
      'Expected 64-bit Mach-O',
    );
    assert.equal(bytes.readUInt32LE(start + 4), cpu, 'Mislabeled CPU');
    assert.equal(
      bytes.readUInt32LE(start + 12),
      6,
      'Expected a dynamic library',
    );
    ranges.push({ start, end: start + size });
  }
  const [a, b] = ranges.sort((x, y) => x.start - y.start);
  assert.ok(a.end <= b.start, 'Overlapping Mach-O slices');
}

function edition(target, config) {
  const { appId, overlay, version } = config;
  assert.ok(
    Number.isInteger(appId) &&
      appId > 0 &&
      appId !== 480 &&
      appId <= 0xffffffff,
    'Supply your Steam App ID',
  );
  assert.ok(
    typeof version === 'string' &&
      /^\d{1,9}\.\d{1,9}\.\d{1,9}$/.test(version) &&
      version !== '0.0.0',
    'Supply a game version',
  );
  const presenters =
    target === 'win32-x64' ? ['composition', 'legacy', 'native'] : ['native'];
  assert.ok(
    presenters.includes(overlay),
    'Select an overlay for the platform.',
  );
  return { version, steam: { appId, overlay, packs: [] } };
}

function library(target, config) {
  const path =
    target === 'win32-x64' ? 'win64/steam_api64.dll' : 'osx/libsteam_api.dylib';
  const dll = localFile(config.runtime, 8 * 1024 * 1024);
  assert.equal(
    basename(config.runtime),
    basename(path),
    'Wrong Steam redistributable',
  );
  assert.equal(
    digest(dll),
    config.sha256,
    'Steam redistributable does not match its reviewed digest.',
  );
  if (target === 'win32-x64') win64(dll);
  else mac(dll);
  return ['app/steam/sdk/redistributable_bin/' + path, dll];
}

/** Select only the trusted depot settings. No path, client secret or developer override can enter the player manifest. */
export async function steamPlayer(files, target, path) {
  assert.ok(
    target === 'win32-x64' || target === 'darwin-universal',
    'Unsupported Steam target',
  );
  const config = JSON.parse(localFile(path, 8192));
  const player = JSON.parse(files.get('app/package.json'));
  const settings = edition(target, config);
  const [name, bytes] = library(target, config);
  const modules = storeModules(target, config.packages);
  const { catalog, bundled, depots } = await stagePacks(
    config.packs,
    settings.version,
    settings.steam.appId,
  );
  settings.steam.packs = catalog;
  for (const [file, data] of bundled) {
    assert.ok(!files.has(file), 'Bundled pack collision');
    files.set(file, data);
  }
  for (const [file, data] of modules) files.set(file, data);
  files.set(name, bytes);
  files.set(
    'app/package.json',
    Buffer.from(pretty({ ...player, ...settings })),
  );
  return depots;
}
