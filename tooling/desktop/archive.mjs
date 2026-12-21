import assert from 'node:assert/strict';
import { lstatSync, readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { createInflateRaw, crc32 } from 'node:zlib';
import { digest } from '../portable/identity.mjs';

// These three releases are single-disk ZIP32, stored or raw DEFLATE. Keep the
// verified bytes in hand so extraction never reopens a swappable archive path.
function pinned({ zip, sha256, target }) {
  const stat = lstatSync(zip);
  assert.ok(
    stat.isFile() && stat.size < 256 * 1024 * 1024,
    'Expected a regular Electron ZIP',
  );
  const bytes = readFileSync(zip);
  assert.equal(digest(bytes), sha256, 'Wrong SHA-256 for Electron ' + target);
  return bytes;
}

function centralDirectory(bytes) {
  const end = bytes.length - 22;
  assert.equal(
    bytes.readUInt32LE(end),
    0x06054b50,
    'Expected stock ZIP footer',
  );
  assert.equal(bytes.readUInt32LE(end + 4), 0, 'Expected a single ZIP volume');
  const count = bytes.readUInt16LE(end + 10);
  const start = bytes.readUInt32LE(end + 16);
  assert.equal(count, bytes.readUInt16LE(end + 8));
  assert.equal(start + bytes.readUInt32LE(end + 12), end);
  return { start, end, count };
}

function localData(bytes, at, name, method, limit) {
  const offset = bytes.readUInt32LE(at + 42);
  assert.equal(bytes.readUInt32LE(offset), 0x04034b50, 'Missing ZIP member');
  assert.equal(bytes.readUInt16LE(offset + 8), method);
  const first = offset + 30;
  const after = first + bytes.readUInt16LE(offset + 26);
  assert.equal(
    bytes.toString('latin1', first, after),
    name,
    'Inconsistent ZIP name',
  );
  const start = after + bytes.readUInt16LE(offset + 28);
  const end = start + bytes.readUInt32LE(at + 20);
  assert.ok(end <= limit, 'Truncated ZIP member');
  return bytes.subarray(start, end);
}

async function* unpack(member) {
  const { packed, method, size, checksum } = member;
  const chunks =
    method === 0
      ? [packed]
      : Readable.from([packed]).pipe(
          createInflateRaw({ chunkSize: 256 * 1024 }),
        );
  let total = 0;
  let sum = 0;
  for await (const chunk of chunks) {
    total += chunk.length;
    assert.ok(total <= size, 'Oversized ZIP member');
    sum = crc32(chunk, sum);
    yield chunk;
  }
  assert.equal(total, size, 'Incorrect ZIP member size');
  assert.equal(sum, checksum, 'Incorrect ZIP member CRC');
}

function memberAt(bytes, at, limit) {
  assert.equal(
    bytes.readUInt32LE(at),
    0x02014b50,
    'Missing ZIP directory entry',
  );
  const method = bytes.readUInt16LE(at + 10);
  assert.ok(method === 0 || method === 8, 'Unexpected ZIP compression');
  const nameEnd = at + 46 + bytes.readUInt16LE(at + 28);
  const name = bytes.toString('latin1', at + 46, nameEnd);
  const packed = localData(bytes, at, name, method, limit);
  const size = bytes.readUInt32LE(at + 24);
  const checksum = bytes.readUInt32LE(at + 16);
  const mode = bytes.readUInt16LE(at + 40);
  const next =
    nameEnd + bytes.readUInt16LE(at + 30) + bytes.readUInt16LE(at + 32);
  return {
    next,
    name,
    mode,
    size,
    chunks: () => unpack({ packed, method, size, checksum }),
  };
}

/** Inspect the pinned distribution once. Stream the large framework only when consumed. */
export function stockMembers(request) {
  return archiveMembers(pinned(request));
}

/** Check local ZIP headers against the directory. Reading each member verifies its size and CRC. */
export function archiveMembers(bytes) {
  const { start, end, count } = centralDirectory(bytes);
  let at = start;
  const members = [];
  for (let i = 0; i < count; i++) {
    const member = memberAt(bytes, at, start);
    members.push(member);
    at = member.next;
  }
  assert.equal(at, end, 'Unexpected data at end of ZIP directory');
  return members;
}
