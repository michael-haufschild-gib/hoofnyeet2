import assert from 'node:assert/strict';
import test from 'node:test';
import { packCatalog } from '../../../apps/desktop/main/pack-data.mjs';
import { testArchive } from '../../desktop/tests/fixture.mjs';
import { runtimeFingerprint } from '../../desktop/tree.mjs';
import { digest, pretty } from '../../portable/identity.mjs';
import { localEvidence } from '../release/evidence.mjs';
import { checkPlayerSource, inspectPlayable } from '../release/players.mjs';
import { reviewSteamPacks, reviewSteamSibling } from '../release/steam.mjs';

void test('player review distinguishes stale source bytes from changed rules and wrong target', async () => {
  const game = { declared: 102, saveVersion: 20 };
  const inputs = { count: 4, digest: digest('current') };
  const inspect = (patch) =>
    checkPlayerSource(
      { target: 'mobile', game, inputs, ...patch },
      'mobile',
      game,
      inputs,
    );
  assert.equal(inspect({}), 'observed');
  assert.equal(
    inspect({ inputs: { count: 4, digest: digest('old') } }),
    'stale-player-sources',
  );
  const gameDrift = () => inspect({ game: { ...game, saveVersion: 19 } });
  assert.deepEqual(await localEvidence(gameDrift), {
    status: 'stale-game-identity',
  });
  assert.deepEqual(await localEvidence(() => inspect({ target: 'desktop' })), {
    status: 'wrong-player-target',
  });
});

void test('the Playables reviewer accepts a 512 KiB advisory and verifies CRC, aliases and public media', async () => {
  const name = 'art/large.webp';
  const data = Buffer.alloc(524288);
  const catalog = [{ path: '/' + name, digest: digest(data) }];
  const sdk = 'https://www.youtube.com/game_api/v1';
  const page = '<script src="' + sdk + '"></script>';
  const total = data.length + page.length;
  const rows = [
    ['index.html', page],
    [name, data],
  ];
  const zip = testArchive(rows);
  const check = (bytes, patch = {}) =>
    inspectPlayable(
      new Map([['app/hoof-and-yeet.zip', bytes]]),
      {
        digest: digest(bytes),
        zip: bytes.length,
        total,
        files: 2,
        sdk,
        oversize: [name],
        ...patch,
      },
      catalog,
    );
  assert.equal((await check(zip)).largeMembers, 1);
  await assert.rejects(check(zip, { oversize: [] }), assert.AssertionError);
  await assert.rejects(check(zip, { total: 4 }), assert.AssertionError);
  const alias = testArchive([...rows, ['INDEX.HTML', 'page']]);
  await assert.rejects(
    check(alias, { files: 3, total: total + 4 }),
    assert.AssertionError,
  );
  data[1] = 1;
  await assert.rejects(check(testArchive(rows)), /stale-playable-media/);
  const central = zip.readUInt32LE(zip.length - 6);
  zip[central + 16] ^= 1;
  await assert.rejects(check(zip), /Incorrect ZIP member CRC/);
});

function steamPack(id, appId, delivery) {
  const paths = ['strings/en.json', 'levels/one.json'];
  const head = {
    id,
    appId,
    delivery,
    format: 1,
    version: 1,
    minGameVersion: '1.0.0',
  };
  const manifest = Buffer.from(pretty({ ...head, files: paths }));
  const text = { [id + ':title']: 'Title', [id + ':one']: 'One' };
  const strings = Buffer.from(pretty({ id: id + ':en', text }));
  const level = Buffer.from(pretty({ id: id + ':one', order: 1 }));
  const pin = (data) => ({ bytes: data.length, digest: digest(data) });
  const files = paths.map((path, index) => ({
    path,
    ...pin([strings, level][index]),
  }));
  const row = { ...head, manifest: pin(manifest), files };
  const prefix =
    (delivery === 'bundled' ? '' : appId + '/') + 'packs/' + id + '/';
  const read = () =>
    new Map([
      [prefix + 'pack.json', () => manifest],
      [prefix + paths[0], () => strings],
      [prefix + paths[1], () => level],
    ]);
  return { row, read, prefix };
}

void test('Steam review distinguishes a missing depot, a loose copy and changed content from two correct destinations', () => {
  const a = steamPack('apples', 4, 'bundled');
  const b = steamPack('bones', 5, 'depot');
  const catalog = packCatalog([a.row, b.row], '1.2.3', 6);
  const check = (files, other) =>
    reviewSteamPacks(catalog, files, { files: other });
  assert.deepEqual(check(a.read(), b.read()), { bundled: 1, separate: 1 });
  assert.deepEqual(reviewSteamPacks([], new Map()), {
    bundled: 0,
    separate: 0,
  });
  assert.throws(
    () => reviewSteamPacks(catalog, a.read()),
    assert.AssertionError,
  );
  assert.throws(() => check(a.read(), new Map()), assert.AssertionError);
  const loose = a.read().set('packs/bones/pack.json', () => Buffer.alloc(0));
  assert.throws(() => check(loose, b.read()), assert.AssertionError);
  const depot = b.read();
  const key = b.prefix + 'levels/one.json';
  const bytes = Buffer.from(depot.get(key)());
  bytes[0] ^= 1;
  depot.set(key, () => bytes);
  assert.throws(() => check(a.read(), depot), /stale-steam-content/);
  const old = packCatalog([a.row], '0.9.0', 6);
  assert.throws(() => reviewSteamPacks(old, a.read()), assert.AssertionError);
});

void test('a matching stock sibling checks non-game files and is optional for missing or outdated stock', async () => {
  const prefix = 'resources/';
  const player = digest('parent receipt');
  const original = Buffer.from('original package');
  const node = (data) => ({ kind: 'file', mode: 0o644, chunks: () => [data] });
  const tree = new Map([
    ['version', node(Buffer.from('electron'))],
    ['resources/app/package.json', node(original)],
  ]);
  const runtime = (await runtimeFingerprint(tree)).digest;
  tree.set('resources/app/package.json', node(Buffer.from('store')));
  tree.set('resources/app/steam/lib', node(Buffer.from('binding')));
  tree.set('resources/app/packs/test', node(Buffer.from('pack')));
  const stage = { prefix, tree, proof: { player } };
  const pair = (stock) => reviewSteamSibling(stage, original, stock);
  const stock = { player, status: 'observed', runtime };
  assert.equal(await pair(stock), 'matched');
  tree.set('version', node(Buffer.from('unpaired')));
  await assert.rejects(pair(stock), /stale-stock-runtime/);
  assert.equal(await pair({ status: 'missing-evidence' }), 'not-compared');
  assert.equal(
    await pair({ ...stock, player: digest('older') }),
    'not-compared',
  );
});
