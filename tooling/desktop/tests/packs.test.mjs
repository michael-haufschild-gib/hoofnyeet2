import assert from 'node:assert/strict';
import {
  chmod,
  link,
  mkdir,
  mkdtemp,
  realpath,
  rename,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { desktopPacks } from '../../../apps/desktop/main/packs.mjs';
import { stagePacks } from '../steam/packs.mjs';

const current = '2.1.0';
const baseAppId = 0xffff_ffff;
const dlc = baseAppId - 1;

async function home(t) {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'fury-stage-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const source = join(root, 'input');
  await mkdir(source);
  return { root, source };
}

function words(id, language, title, label) {
  return {
    id: id + ':' + language,
    text: { [id + ':title']: title, [id + ':one']: label },
  };
}

async function write(root, path, value) {
  const file = join(root, path);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(value));
}

async function make(source, id, appId, delivery) {
  const root = join(source, id);
  const files = ['levels/one.json', 'strings/en.json', 'strings/es.json'];
  const data = {
    format: 1,
    id,
    version: 2,
    delivery,
    appId,
    minGameVersion: '1.10.0',
    files,
  };
  await write(root, 'pack.json', data);
  await write(root, files[0], { id: id + ':one', order: 1 });
  await write(root, files[1], words(id, 'en', 'Park', 'First'));
  await write(root, files[2], words(id, 'es', 'Parque', 'Primero'));
  return data;
}

async function install(root, entries) {
  for (const [path, data] of entries) {
    const file = join(root, path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, data);
  }
}

function prepare(source) {
  return stagePacks(source, current, baseAppId);
}

void test('Without private pack input the shipping inventory is empty and has no SDK requirement', async () => {
  assert.deepEqual(await stagePacks(), {
    catalog: [],
    bundled: new Map(),
    depots: new Map(),
  });
  await assert.rejects(prepare('packs'), /absolute/);
});

void test('Bundled and depot outputs mount independently and yield translated names after a live install', async (t) => {
  const { root, source } = await home(t);
  await make(source, 'late', dlc, 'depot');
  const fixed = await make(source, 'early', dlc - 1, 'bundled');
  const { catalog, bundled, depots } = await prepare(source);
  assert.deepEqual(
    catalog.map(({ id }) => id),
    ['early', 'late'],
  );
  assert.deepEqual([...depots.keys()], [dlc]);
  const paths = ['pack.json', ...fixed.files];
  assert.deepEqual(
    [...bundled.keys()],
    paths.map((name) => 'app/packs/early/' + name),
  );
  assert.deepEqual(
    [...depots.get(dlc).keys()],
    paths.map((name) => 'packs/late/' + name),
  );
  assert.equal(JSON.stringify(catalog).includes(source), false);
  const resources = join(root, 'resources');
  const installRoot = join(root, 'install');
  await install(resources, bundled);
  const packs = desktopPacks({
    catalog: JSON.parse(JSON.stringify(catalog)),
    gameVersion: current,
    baseAppId,
    root: join(resources, 'app/packs'),
    depotRoot: join(installRoot, 'packs'),
    account: () => '9007199254740993',
    apps: { isSubscribedApp: () => true, isDlcInstalled: (id) => id === dlc },
  });
  const states = async () => (await packs.refresh()).map(({ state }) => state);
  assert.deepEqual(await states(), ['ready', 'waiting']);
  assert.deepEqual(await packs.select('late'), { id: 'base' });
  await install(installRoot, depots.get(dlc));
  assert.deepEqual(await states(), ['ready', 'ready']);
  const url = 'fury://game/packs/late/levels/one.json';
  assert.deepEqual(await packs.select('late', 'es-MX'), {
    id: 'late',
    version: 2,
    title: 'Parque',
    locale: 'es',
    assets: [{ id: 'late:one', label: 'Primero', type: 'level', url }],
  });
  assert.equal((await packs.select('early', 'de')).title, 'Park');
  const request = new Request(url);
  assert.deepEqual(await (await packs.reply(request)).json(), {
    id: 'late:one',
    order: 1,
  });
  await rm(join(installRoot, 'packs/late/strings/en.json'));
  assert.deepEqual(await states(), ['ready', 'waiting']);
  assert.equal((await packs.reply(request)).status, 404);
  assert.equal((await packs.select('early', 'es')).title, 'Parque');
});

void test('An invalid release, conflicting identity or future minimum cannot enter a distribution', async (t) => {
  const { source } = await home(t);
  const row = await make(source, 'trial', dlc, 'depot');
  for (const delta of [
    { appId: baseAppId },
    { version: 0 },
    { format: 2 },
    { minGameVersion: '2.2.0' },
    { minGameVersion: '2.1.0-preview' },
    { id: 'alias' },
    { scripts: ['addon.js'] },
    { files: ['../outside.json'] },
    { files: [...row.files, row.files[0]] },
    { files: ['levels/one.json'] },
    { files: [...row.files, 'art/one.webp'] },
  ]) {
    await write(source, 'trial/pack.json', { ...row, ...delta });
    await assert.rejects(prepare(source), /pack/i);
  }
  await write(source, 'trial/pack.json', row);
  await make(source, 'next', dlc, 'bundled');
  await assert.rejects(prepare(source), /Duplicate pack/);
});

void test('Missing, foreign or executable translation fields fail staging before bytes are exported', async (t) => {
  const { source } = await home(t);
  await make(source, 'trial', dlc, 'depot');
  for (const data of [
    { id: 'trial:es', text: { 'trial:title': 'Parque' } },
    words('other', 'es', 'Parque', 'Primero'),
    words('trial', 'fr', 'Parque', 'Primero'),
    words('trial', 'es', 'Parque', '<script>1</script>'),
    words('trial', 'es', 'Parque', 3),
    words('trial', 'es', 'Parque', '  '),
  ]) {
    await write(source, 'trial/strings/es.json', data);
    await assert.rejects(prepare(source), /pack/i);
  }
});

void test('The staging reader refuses unlisted files, executable bytes, directory links and shared inodes', async (t) => {
  const { source, root } = await home(t);
  await make(source, 'trial', dlc, 'bundled');
  const hidden = join(source, 'trial/levels/extra.js');
  await writeFile(hidden, 'payload');
  await assert.rejects(prepare(source), /pack/i);
  await rm(hidden);
  const file = join(source, 'trial/pack.json');
  await chmod(file, 0o700);
  await assert.rejects(prepare(source), /pack/i);
  await chmod(file, 0o600);
  await link(file, join(root, 'other'));
  await assert.rejects(prepare(source), /pack/i);
  await rm(join(root, 'other'));
  const levels = join(source, 'trial/levels');
  const moved = join(root, 'moved');
  await rename(levels, moved);
  await symlink(moved, levels, 'junction');
  await assert.rejects(prepare(source), /pack/i);
});
