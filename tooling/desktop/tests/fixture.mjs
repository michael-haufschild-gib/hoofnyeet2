import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { crc32, deflateRawSync } from 'node:zlib';
import { deliverPlayer, verifyPlayer } from '../../build/delivery.mjs';
import { digest } from '../../portable/identity.mjs';
import { runtimeRequest } from '../cli.mjs';
import { stageRuntime } from '../stage.mjs';

// Tiny ZIPs exercise the real reader on every test host without a vendor binary.
function member([path, text = '', mode = 0o100644], offset) {
  const name = Buffer.from(path);
  const body = Buffer.from(text);
  const method = body.length > 5 ? 8 : 0;
  const data = method === 8 ? deflateRawSync(body) : body;
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(method, 8);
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

/** Store ordinary files, explicit directories and framework links in one local ZIP. */
export function testArchive(rows) {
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

const contents = 'Electron.app/Contents/';
const framework = contents + 'Frameworks/Electron Framework.framework/';
const version = '45.8.2';
const engine = JSON.stringify({
  main: 'index.mjs',
  engines: { electron: version },
});

/** A miniature embedded app and either platform's unmodified resource layout. */
export function rehearsal(t, target = 'darwin-arm64') {
  const root = mkdtempSync(join(tmpdir(), 'fury-runtime-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const out = join(root, 'output');
  const zip = join(root, 'input with spaces.zip');
  const win = target === 'win32-x64';
  const resources = win ? 'resources' : contents + 'Resources';
  const launcher = win ? 'electron.exe' : contents + 'MacOS/Electron';
  const stock = [
    ['LICENSE', 'Electron licence'],
    ['LICENSES.chromium.html', 'Chromium licences'],
    ['version', version],
    [launcher, 'miniature stock binary', win ? 0 : 0o100755],
    [resources + '/default_app.asar', 'sample'],
  ];
  if (win)
    stock.push(
      ['resources.pak', 'translated'],
      ['locales/en-US.pak', 'English'],
    );
  else
    stock.push(
      [contents + 'Info.plist', 'stock'],
      [contents + 'Resources/en.lproj/', '', 0o40755],
      [framework + 'Versions/A/Electron Framework', 'code', 0o100755],
      [framework + 'Versions/Current', 'A', 0o120755],
      [
        framework + 'Electron Framework',
        'Versions/Current/Electron Framework',
        0o120755,
      ],
    );
  const source = new Map([
    ['app/package.json', Buffer.from(engine)],
    ['app/index.mjs', Buffer.from('offline')],
    ['app/preload.cjs', Buffer.from('preload')],
    ['app/player.json', Buffer.from('manifest')],
    ['app/player/index.html', Buffer.from('Hoof & Yeet')],
    ['app/player/art/rig.webp', Buffer.from([0, 1, 0, 255])],
  ]);
  const stamp = {
    target: 'desktop',
    electron: version,
    game: { declared: 102 },
  };
  deliverPlayer(out, stamp, source);
  const base = join(out, 'desktop-dev');
  const packaged = join(base, target);
  const runtime = join(packaged, 'runtime');
  const app = join(runtime, resources, 'app');
  const raw = testArchive(stock);
  writeFileSync(zip, raw);
  const proof = () => verifyPlayer(out, stamp, source);
  const run = (action, audit = proof, sha256 = digest(raw)) => {
    const request = runtimeRequest([action, '--target', target], zip);
    return stageRuntime(out, { ...request, sha256 }, audit);
  };
  return {
    root,
    out,
    zip,
    base,
    packaged,
    runtime,
    app,
    launcher,
    resources,
    framework,
    stock,
    source,
    stamp,
    raw,
    run,
    proof,
  };
}
