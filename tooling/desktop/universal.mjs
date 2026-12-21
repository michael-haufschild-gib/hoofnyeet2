import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { open } from 'node:fs/promises';
import { join } from 'node:path';
import { stockMembers } from './archive.mjs';

// mach-o/fat.h uses big-endian fields even for these little-endian payloads.
// Both slices start on 16 KiB pages. Nothing inside a signed slice changes.
const page = 16384;
const intel = 0x01000007;
const silicon = 0x0100000c;
const contents = 'Electron.app/Contents/';
const frameworks = contents + 'Frameworks/';
const framework = frameworks + 'Electron Framework.framework/Versions/A/';
const prefix = framework + 'Resources/v8_context_snapshot.';

// These exact roles ship in the pinned release. A new native helper or
// framework must participate in slice validation before it can ship.
const roles = new Map([
  [contents + 'MacOS/Electron', 2],
  [framework + 'Helpers/app_shim_loader', 2],
  [framework + 'Helpers/chrome_crashpad_handler', 2],
  [frameworks + 'Squirrel.framework/Versions/A/Resources/ShipIt', 2],
  [framework + 'Electron Framework', 6],
  [framework + 'Libraries/libffmpeg.dylib', 6],
  [framework + 'Libraries/libvk_swiftshader.dylib', 6],
]);
for (const suffix of ['', ' (GPU)', ' (Plugin)', ' (Renderer)']) {
  const app = 'Electron Helper' + suffix;
  roles.set(frameworks + app + '.app/Contents/MacOS/' + app, 2);
}
for (const lib of ['Mantle', 'ReactiveObjC', 'Squirrel'])
  roles.set(frameworks + lib + '.framework/Versions/A/' + lib, 6);

function archive(request, cpu) {
  const items = stockMembers({
    target: 'darwin-' + cpu,
    sha256: request.sha256[cpu],
    zip: request.zip[cpu],
  });
  const files = new Map(items.map((item) => [item.name, item]));
  assert.equal(files.size, items.length, 'Duplicate ZIP entry');
  return files;
}

function snapshot(files, arch) {
  const name = prefix + arch + '.bin';
  const file = files.get(name);
  assert.ok(
    file?.mode === 0o100644 && file.size > 0,
    'Missing V8 snapshot ' + arch,
  );
  files.delete(name);
  return file;
}

// Hash one member at a time. A single framework slice exceeds 200 MiB.
async function inspect(item) {
  const hash = createHash('sha256');
  const header = Buffer.alloc(32);
  let copied = 0;
  for await (const part of item.chunks()) {
    hash.update(part);
    if (copied < header.length) copied += part.copy(header, copied);
  }
  return { header, sha256: hash.digest('hex') };
}

function slice(item, info, cpu) {
  const { header, sha256 } = info;
  const type = header.readUInt32LE(12);
  const subtype = header.readUInt32LE(8);
  assert.ok(
    item.size >= 32 && header.readUInt32LE(0) === 0xfeedfacf,
    'Expected thin Mach-O',
  );
  assert.equal(header.readUInt32LE(4), cpu, 'Wrong Mach-O architecture');
  const supported =
    cpu === intel ? subtype === 3 || subtype === 0x80000003 : subtype === 0;
  assert.ok(
    supported && type === roles.get(item.name),
    'Unexpected Mach-O type or path ' + item.name,
  );
  return { item, cpu, subtype, sha256 };
}

function describe(header, at, record, offset) {
  header.writeUInt32BE(record.cpu, at);
  header.writeUInt32BE(record.subtype, at + 4);
  header.writeUInt32BE(offset, at + 8);
  header.writeUInt32BE(record.item.size, at + 12);
  header.writeUInt32BE(14, at + 16);
}

function combine(x64, arm64) {
  const end = page + x64.item.size;
  const next = Math.ceil(end / page) * page;
  const size = next + arm64.item.size;
  assert.ok(size <= 0xffffffff, 'Universal member too large');
  const header = Buffer.alloc(page);
  header.writeUInt32BE(0xcafebabe);
  header.writeUInt32BE(2, 4);
  describe(header, 8, x64, page);
  describe(header, 28, arm64, next);
  return {
    name: x64.item.name,
    mode: x64.item.mode,
    size,
    slices: [x64, arm64],
    async *chunks() {
      yield header;
      yield* x64.item.chunks();
      if (next > end) yield Buffer.alloc(next - end);
      yield* arm64.item.chunks();
    },
  };
}

async function common(x, a) {
  assert.equal(x.mode, a?.mode, 'Unmatched runtime path or mode ' + x.name);
  assert.ok(!x.name.startsWith(prefix), 'Unexpected V8 snapshot');
  const left = await inspect(x);
  const right = await inspect(a);
  if (x.mode === 0o100755)
    return combine(slice(x, left, intel), slice(a, right, silicon));
  assert.notEqual(
    left.header.readUInt32LE(0),
    0xfeedfacf,
    'Unexpected Mach-O resource',
  );
  assert.equal(
    left.sha256,
    right.sha256,
    'Mismatched runtime resource ' + x.name,
  );
  return x;
}

/** Join the pinned stock runtime before adding one independently verified player. */
export async function universalMembers(request) {
  const arm = archive(request, 'arm64');
  const x64 = archive(request, 'x64');
  const a = snapshot(arm, 'arm64');
  const x = snapshot(x64, 'x86_64');
  assert.ok(!x64.has(a.name) && !arm.has(x.name), 'Unexpected V8 snapshot');
  assert.equal(arm.size, x64.size, 'Mismatched runtime paths');
  const members = [];
  for (const [name, item] of x64)
    members.push(await common(item, arm.get(name)));
  assert.equal(
    members.filter((item) => item.slices).length,
    roles.size,
    'Missing Mach-O pair',
  );
  return [...members, x, a];
}

// Read offsets from the finished file, independently of the writer. Compare
// each slice directly with its ZIP member, including any embedded signature.
async function verifySlice(file, record, expected, start) {
  assert.equal(record.readUInt32BE(0), expected.cpu, 'Wrong universal CPU');
  assert.equal(
    record.readUInt32BE(4),
    expected.subtype,
    'Wrong universal subtype',
  );
  const offset = record.readUInt32BE(8);
  const size = record.readUInt32BE(12);
  assert.ok(
    offset >= start && offset % page === 0,
    'Invalid universal slice offset',
  );
  assert.equal(record.readUInt32BE(16), 14, 'Wrong slice alignment');
  assert.equal(size, expected.item.size, 'Wrong slice size');
  const hash = createHash('sha256');
  const end = offset + size;
  for await (const part of file.createReadStream({
    start: offset,
    end: end - 1,
    autoClose: false,
  }))
    hash.update(part);
  assert.equal(hash.digest('hex'), expected.sha256, 'Changed universal slice');
  return end;
}

/** Check every native payload after the full path, mode and byte audit has passed. */
export async function checkUniversalSlices(runtime, members) {
  for (const item of members) {
    if (!item.slices) continue;
    const file = await open(join(runtime, item.name), 'r');
    try {
      const header = Buffer.alloc(48);
      assert.equal(
        (await file.read(header)).bytesRead,
        48,
        'Truncated Mach-O header',
      );
      assert.equal(
        header.readUInt32BE(0),
        0xcafebabe,
        'Expected universal Mach-O',
      );
      assert.equal(header.readUInt32BE(4), 2, 'Expected two slices');
      const end = await verifySlice(
        file,
        header.subarray(8, 28),
        item.slices[0],
        48,
      );
      const length = await verifySlice(
        file,
        header.subarray(28),
        item.slices[1],
        end,
      );
      assert.equal((await file.stat()).size, length, 'Trailing universal data');
    } finally {
      await file.close();
    }
  }
}
