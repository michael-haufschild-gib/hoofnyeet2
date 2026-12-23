import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { digest, pretty } from '../../portable/identity.mjs';
import { depotRequest } from '../cli.mjs';
import { depotLayout } from '../layout.mjs';
import { runtimeFingerprint } from '../tree.mjs';
import { stageRuntime } from '../stage.mjs';
import { steamPlayer } from '../steam/player.mjs';
import { storeModules } from '../steam/modules.mjs';

void test('Steam staging is opt-in on both platforms and cleanup does not require access to release inputs', () => {
  const args = ['clean', '--target', 'win32-x64'];
  const ordinary = depotRequest(args, { FURY_STEAM_CONFIG: '/tmp/ignored' });
  assert.equal(Object.hasOwn(ordinary, 'steam'), false);
  const steam = depotRequest(['clean', '--steam', '--target', 'win32-x64'], {});
  assert.equal(steam.steam, true);
  assert.equal(steam.config, undefined);
  assert.throws(
    () => depotRequest(['clean', '--steam', '--target', 'darwin-arm64'], {}),
    /requires/,
  );
  const files = {
    FURY_ELECTRON_ARM64_ZIP: join(tmpdir(), 'a.zip'),
    FURY_ELECTRON_X64_ZIP: join(tmpdir(), 'b.zip'),
  };
  const request = ['audit', '--steam', '--target', 'darwin-universal'];
  assert.throws(() => depotRequest(request, files), /FURY_STEAM_CONFIG/);
  const config = join(tmpdir(), 'fury-store.json');
  assert.equal(
    depotRequest(request, { ...files, FURY_STEAM_CONFIG: config }).config,
    config,
  );
});

async function depot(t) {
  const root = await mkdtemp(join(tmpdir(), 'fury-delivery-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const data = Buffer.alloc(144);
  const config = join(root, 'config.json');
  const settings = {
    appId: 655356,
    overlay: 'native',
    version: '1.4.2',
    runtime: join(root, 'libsteam_api.dylib'),
    packages: root,
  };
  const player = new Map([['app/package.json', Buffer.from('{}')]]);
  const load = async (target, expected, sha256 = digest(data)) => {
    await writeFile(settings.runtime, data);
    await writeFile(config, JSON.stringify({ ...settings, sha256 }));
    await assert.rejects(steamPlayer(player, target, config), expected);
    assert.deepEqual([...player.keys()], ['app/package.json']);
    assert.equal(String(player.get('app/package.json')), '{}');
  };
  return { data, settings, load, root, player };
}

void test('a sample App ID, changed runtime, missing Intel slice or disguised Windows library cannot enter a player', async (t) => {
  const { data, settings, load, root, player } = await depot(t);
  const mac = 'darwin-universal';
  settings.appId = 480;
  await load(mac, /App ID/);
  settings.appId = 654322;
  await load(mac, /reviewed digest/, 'a'.repeat(64));
  await load(mac, /universal library/);
  data.writeUInt32BE(0xcafebabe);
  data.writeUInt32BE(1, 4);
  await load(mac, /two architectures/);
  settings.runtime = join(root, 'steam_api64.dll');
  await load('win32-x64', /Windows library/);
  data.writeUInt16LE(0x5a4d);
  data.writeUInt32LE(64, 60);
  data.writeUInt32LE(0x4550, 64);
  data.writeUInt16LE(0xaa64, 68);
  await load('win32-x64', /x64/);
  assert.deepEqual([...player], [['app/package.json', Buffer.from('{}')]]);
});

void test('a changed registry package fails the exact digest before any decompression or installation', async (t) => {
  const { root } = await depot(t);
  await writeFile(
    join(root, 'steamworks-ffi-node-0.12.0.tgz'),
    'not the reviewed binding',
  );
  assert.throws(
    () => storeModules('win32-x64', root),
    /Wrong dependency archive steamworks-ffi-node/,
  );
});

void test('Two optional Steam depots keep root-relative installs separate from the signed game and each other', async (t) => {
  const { root } = await depot(t);
  const pack = 'packs/court/crowd.webp';
  const images = new Map([
    [7734, new Map([[pack, Buffer.from('grid')]])],
    [7735, new Map([[pack, Buffer.from('glasses')]])],
  ]);
  const staged = join(root, 'depots');
  const files = depotLayout(images);
  const { count } = await runtimeFingerprint(files, staged);
  assert.equal(count, 8);
  assert.deepEqual([...depotLayout()], []);
  for (const [id, expected] of [
    [7734, 'grid'],
    [7735, 'glasses'],
  ])
    assert.equal(
      await readFile(join(staged, String(id), pack), 'utf8'),
      expected,
    );
});

void test('An aliased, misplaced or reserved Windows DLC name fails before staging either platform', () => {
  const image = Buffer.from('horse');
  const planned = (...paths) =>
    depotLayout(new Map([[5544, new Map(paths.map((path) => [path, image]))]]));
  assert.throws(
    () => planned('packs/set/cap.webp', 'packs/SET/coat.webp'),
    /Aliased/,
  );
  assert.throws(() => planned('app/packs/set/cap.webp'), /Unrecognized/);
  for (const path of [
    'packs/set/../cap.webp',
    'packs//cap.webp',
    'packs/set/NUL.webp',
    'packs/set/coat.',
    'packs/test\\cap.webp',
  ])
    assert.throws(() => planned(path), /Invalid distribution/);
  assert.throws(
    () => planned('packs/set', 'packs/set/coat.webp'),
    /Conflicting/,
  );
  assert.throws(() => planned(), /Invalid content depot/);
});

void test('Steam cleanup preserves the base runtime and a changed optional depot until every file matches the receipt', async (t) => {
  const { root } = await depot(t);
  const request = depotRequest(
    ['clean', '--steam', '--target', 'win32-x64'],
    {},
  );
  const { target, electron, sha256 } = request;
  const folder = join(root, 'desktop-steam', target);
  await mkdir(folder, { recursive: true });
  const src = Buffer.from('unchanged');
  const binary = new Map([
    ['electron.exe', { kind: 'file', mode: 0o644, chunks: () => [src] }],
  ]);
  const tree = await runtimeFingerprint(binary, join(folder, 'runtime'));
  const pack = 'packs/hoof/boot.webp';
  const nodes = depotLayout(new Map([[4404, new Map([[pack, src]])]]));
  const depots = await runtimeFingerprint(nodes, join(folder, 'depots'));
  const claim = {
    format: 1,
    product: 'Hoof and Yeet private Steam rehearsal',
    target,
    electron,
    sha256,
    player: digest(src),
    tree,
    depots,
  };
  await writeFile(
    join(folder, 'receipt.json'),
    pretty({ ...claim, digest: digest(pretty(claim)) }),
  );
  const file = join(folder, 'depots', '4404', pack);
  await writeFile(file, 'different');
  await assert.rejects(stageRuntime(root, request), /Modified desktop package/);
  assert.equal(
    await readFile(join(folder, 'runtime', 'electron.exe'), 'utf8'),
    'unchanged',
  );
  assert.equal(await readFile(file, 'utf8'), 'different');
  await writeFile(file, src);
  await stageRuntime(root, request);
  await assert.rejects(readFile(file), { code: 'ENOENT' });
});
void test('the Steam package command stages only the requested private target and rejects missing release settings', async () => {
  const { scripts } = JSON.parse(
    await readFile(new URL('../../../package.json', import.meta.url), 'utf8'),
  );
  const [node, cli, ...prefix] = scripts['package:steam'].split(' ');
  assert.deepEqual([node, cli], ['node', 'tooling/desktop/cli.mjs']);
  const args = [...prefix, '--target', 'win32-x64'];
  const env = { FURY_ELECTRON_ZIP: join(tmpdir(), 'e.zip') };
  assert.throws(() => depotRequest(args, env), /FURY_STEAM_CONFIG/);
  const request = depotRequest(args, {
    ...env,
    FURY_STEAM_CONFIG: join(tmpdir(), 'release.json'),
  });
  assert.deepEqual(
    [request.action, request.target, request.steam],
    ['build', 'win32-x64', true],
  );
  assert.throws(() => depotRequest([...args, '--steam'], env), /Use node/);
});
