import assert from 'node:assert/strict';
import { crc32, deflateRawSync } from 'node:zlib';

// Small, single-volume archives. A fixed DOS date keeps proof reproducible across machines.
function member([path, text = '', mode = 0o100644], offset) {
  const name = Buffer.from(path);
  const body = Buffer.from(text);
  assert.ok(
    /^[\x20-\x7e]+$/.test(path) && name.length < 65536,
    'Expected an ASCII member name',
  );
  const method =
    body.length > 5 && !/\.(mp3|webp|avif|woff2)$/.test(path) ? 8 : 0;
  const data = method === 8 ? deflateRawSync(body) : body;
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(method, 8);
  header.writeUInt16LE(0x21, 12);
  header.writeUInt32LE(crc32(body), 14);
  header.writeUInt32LE(data.length, 18);
  header.writeUInt32LE(body.length, 22);
  header.writeUInt16LE(name.length, 26);
  const entry = Buffer.alloc(46);
  entry.writeUInt32LE(0x02014b50);
  entry.writeUInt16LE(0x0314, 4);
  header.copy(entry, 6, 4);
  entry.writeUInt32LE(mode * 65536, 38);
  entry.writeUInt32LE(offset, 42);
  return {
    local: Buffer.concat([header, name, data]),
    record: Buffer.concat([entry, name]),
  };
}

/** Store a table of validated ASCII names and their bytes in the supplied order. */
export function archiveBytes(rows) {
  assert.ok(rows.length > 0 && rows.length < 65535, 'Expected ZIP32 members');
  const directory = [];
  const payloads = [];
  let start = 0;
  for (const row of rows) {
    const { local, record } = member(row, start);
    start += local.length;
    payloads.push(local);
    directory.push(record);
  }
  const records = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(rows.length, 8);
  end.writeUInt16LE(rows.length, 10);
  end.writeUInt32LE(records.length, 12);
  end.writeUInt32LE(start, 16);
  return Buffer.concat([...payloads, records, end]);
}
