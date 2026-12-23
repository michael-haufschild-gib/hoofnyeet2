import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { archiveBytes as testArchive } from '../../build/archive.mjs';
export { testArchive };
import { deliverPlayer, verifyPlayer } from '../../build/delivery.mjs';
import { digest } from '../../portable/identity.mjs';
import { runtimeRequest } from '../cli.mjs';
import { stageRuntime } from '../stage.mjs';

const contents = 'Electron.app/Contents/';
const framework = contents + 'Frameworks/Electron Framework.framework/';
const version = '45.8.2';
const engine = JSON.stringify({
  productName: 'Hoof and Yeet',
  version: '0.0.0',
  main: 'index.mjs',
  engines: { electron: version },
});

/** A miniature embedded app and either platform's unmodified resource layout. */
export function rehearsal(t, target = 'darwin-arm64', branding) {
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
    [
      launcher,
      branding?.launcher ?? 'miniature stock binary',
      win ? 0 : 0o100755,
    ],
    [resources + '/default_app.asar', 'sample'],
  ];
  if (win)
    stock.push(
      ['resources.pak', 'translated'],
      ['electron_wer.dll', 'stock crash helper'],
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
    ['app/buttercup.ico', branding?.ico ?? Buffer.from('fixture launcher')],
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
