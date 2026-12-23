import assert from 'node:assert/strict';
import {
  link,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { decodeSave, encodeSave, stateHash } from '../packages/core/src/index';
import { openStore } from '../packages/platform/src/index';
import { KEYBOARD_SAVE } from '../games/fury/src/save/keyboard';
import { FURY_SAVE, type FurySave } from '../games/fury/src/save/save';
import { optionsFor, planRun } from '../games/fury/src/ui/selection';
import { createFury } from '../games/fury/src/sim/sim';
import { SteamCampaign } from '../apps/desktop/main/campaign.mjs';
import { steamFiles } from '../apps/desktop/main/cloud.mjs';
import { localFiles } from '../apps/desktop/main/files.mjs';
import { exitLifecycle } from '../apps/desktop/src/bootstrap';
import { mountDesktopProfile } from './desktop-profile';

const { key, version } = FURY_SAVE;
const primary = 'progress.kv';
const previous = primary + '.previous';
const entry = planRun('challenge', FURY_SAVE.fresh(), 415).resume;
const data = { ...FURY_SAVE.fresh(), best: 78, feats: ['paste'], run: entry };
const campaign = encodeSave(FURY_SAVE, data);
const record = (text: string | null, revision = 4) =>
  JSON.stringify({ format: 1, revision, text });
const map = KEYBOARD_SAVE.fresh();
const custom = { ...map, L: [{ code: 'KeyQ', label: 'Q' }, ...map.L.slice(1)] };

async function folder(
  t: TestContext,
  current: string | null = '{',
  backup: string | null = record(campaign),
) {
  const root = await mkdtemp(join(tmpdir(), 'fury-previous-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  if (current !== null) await writeFile(join(root, primary), current);
  if (backup !== null) await writeFile(join(root, previous), backup);
  return root;
}

async function bytes(root: string) {
  const copy = new Map<string, Buffer>();
  for (const name of await readdir(root))
    copy.set(name, await readFile(join(root, name)));
  return copy;
}

void test('A broken campaign envelope offers the exact previous level without starting or writing before consent', async (t) => {
  const root = await folder(t, null, null);
  const writer = localFiles(root);
  for (const revision of [4, 5]) {
    const text = encodeSave(FURY_SAVE, { ...data, music: revision === 4 });
    assert.equal((await writer.commit({ key, revision, text })).status, 'ok');
  }
  await writer.close();
  assert.equal(await readFile(join(root, previous), 'utf8'), record(campaign));
  await writeFile(join(root, primary), Buffer.from([0xff]));
  await writeFile(
    join(root, 'keyboard.kv'),
    record(encodeSave(KEYBOARD_SAVE, custom)),
  );
  await writeFile(
    join(root, 'boot.kv'),
    record(JSON.stringify({ version: 1, data: { clean: false, crashes: 3 } })),
  );
  const before = await bytes(root);
  const files = localFiles(root);
  const { inspect, handlers, event, ipc, load } = mountDesktopProfile(files);
  const plan = await inspect();
  assert.equal(plan.kind, 'backup');
  assert.equal(plan.level, 16);
  assert.deepEqual(await bytes(root), before);
  assert.throws(
    () =>
      handlers.get('profile:commit')(event, {
        key,
        revision: 6,
        text: campaign,
      }),
    /denied/,
  );
  const kv = await plan.accept();
  await assert.rejects(plan.accept(), /denied|used/);
  ipc.emit('profile:ready', event);
  await assert.rejects(load('previous'), /denied/);
  assert.equal(kv.get('kiln:boot'), null);
  assert.deepEqual(decodeSave(KEYBOARD_SAVE, (k) => kv.get(k)).value, custom);
  const exit = { finish: async () => false };
  const life = exitLifecycle({
    load,
    retry() {
      assert.fail('Recovery cannot restart the game.');
    },
    async commit() {
      assert.fail('A temporary campaign cannot write to disk.');
    },
    beforeExit(finish) {
      exit.finish = finish;
    },
  });
  const store = openStore(FURY_SAVE, kv, life);
  assert.deepEqual(store.read(), data);
  const awake = (save: FurySave) =>
    stateHash(createFury(optionsFor(planRun('continue', save), save)));
  assert.equal(awake(store.read()), awake(data));
  assert.equal(
    store.commit((value) => ({ ...value, coins: 92 })),
    'ok',
  );
  assert.equal(kv.remove(KEYBOARD_SAVE.key), 'ok');
  assert.equal(decodeSave(FURY_SAVE, (k) => kv.get(k)).value.coins, 92);
  assert.equal(await exit.finish(), true);
  store.close();
  await files.close();
  assert.deepEqual(await bytes(root), before);
});

void test('A normal, legacy, partial or newer campaign never reads even an unsafe backup', async (t) => {
  for (const [current, expected] of [
    [null, 'legacy'],
    [record(campaign), 'current'],
    [
      record(JSON.stringify({ version: version - 1, data: { music: false } })),
      'migrated',
    ],
    [record(JSON.stringify({ version: version + 1, data: null })), 'newer'],
    [record(JSON.stringify({ version: version + 1 })), 'corrupt'],
  ] as const) {
    const root = await folder(t, current, null);
    if (!current)
      await writeFile(join(root, 'legacy.kv'), JSON.stringify(data));
    await mkdir(join(root, previous));
    const { inspect } = mountDesktopProfile(localFiles(root));
    const plan = await inspect();
    assert.equal(plan.kind, 'disk');
    const found = decodeSave(
      FURY_SAVE,
      (name) => plan.records.find((r) => r.key === name)?.text ?? null,
    );
    assert.equal(found.from === 'fresh' ? found.why : found.from, expected);
    if (expected === 'migrated') assert.equal(found.value.music, false);
  }
});

void test('The game rejects false checkpoint defaults, lost perks and newer or unusable backups', async (t) => {
  const invalid = (run: unknown) =>
    record(JSON.stringify({ version, data: { ...data, run } }));
  for (const backup of [
    null,
    '{',
    record(null),
    record('null'),
    record(campaign, 7),
    record(JSON.stringify({ version, data: { ...data, best: -3 } })),
    record(JSON.stringify({ version: version + 1, data })),
    invalid(null),
    invalid({ tally: {} }),
    invalid({ ...entry, perks: ['unknown'] }),
    invalid({ ...entry, stop: -1 }),
    invalid({ ...entry, seed: Number.MAX_SAFE_INTEGER + 1 }),
    invalid({ ...entry, tally: {} }),
    invalid({ ...entry, clock: { runTicks: 2, levelTicks: 3, partial: true } }),
  ]) {
    const root = await folder(t, record('{', 7), backup);
    const before = await bytes(root);
    await assert.rejects(
      mountDesktopProfile(localFiles(root)).inspect(),
      /checkpoint|backup/i,
    );
    assert.deepEqual(await bytes(root), before);
  }
});

void test('An erased checkpoint and each rejected v19 or v20 payload require a deliberate second read', async (t) => {
  for (const v of [version - 1, version]) {
    for (const damaged of [
      null,
      [],
      true,
      2,
      'bad',
      { run: {} },
      { run: { tally: {} } },
    ]) {
      const raw = record(JSON.stringify({ version: v, data: damaged }), 7);
      const prior = record(JSON.stringify({ version: v, data }));
      const root = await folder(t, raw, prior);
      const plan = await mountDesktopProfile(localFiles(root)).inspect();
      assert.equal(plan.kind, 'backup');
      assert.equal(plan.level, 16);
      const kv = await plan.accept();
      assert.deepEqual(
        decodeSave(FURY_SAVE, (k) => kv.get(k)).value.run,
        entry,
      );
      assert.equal(await readFile(join(root, primary), 'utf8'), raw);
      assert.equal(await readFile(join(root, previous), 'utf8'), prior);
    }
  }
});

void test('Neither the current nor the previous campaign can be a link, directory or unsupported file format', async (t) => {
  for (const name of [primary, previous]) {
    const root = await folder(t);
    const target = join(root, name);
    const source = target + '.other';
    await rename(target, source);
    const before = await readFile(source);
    for (const connect of [link, symlink]) {
      await connect(source, target);
      await assert.rejects(
        mountDesktopProfile(localFiles(root)).inspect(),
        /private save file/,
      );
      await rm(target);
    }
    await mkdir(target);
    await assert.rejects(
      mountDesktopProfile(localFiles(root)).inspect(),
      /private save file/,
    );
    await rm(target, { recursive: true });
    await writeFile(
      target,
      JSON.stringify({ format: 2, revision: 9, text: campaign }),
    );
    await assert.rejects(
      mountDesktopProfile(localFiles(root)).inspect(),
      /envelope/,
    );
    assert.deepEqual(await readFile(source), before);
  }
});

void test('Replacing either file or its account directory invalidates a pending choice even at the same revision', async (t) => {
  for (const name of [primary, previous, 'folder']) {
    const root = await folder(t, record('{', 7));
    const plan = await mountDesktopProfile(localFiles(root)).inspect();
    assert.equal(plan.kind, 'backup');
    if (name === 'folder') {
      const moved = root + '-old';
      t.after(() => rm(moved, { recursive: true, force: true }));
      await rename(root, moved);
      await mkdir(root);
      for (const [path, content] of await bytes(moved))
        await writeFile(join(root, path), content);
    } else {
      await writeFile(
        join(root, name),
        name === primary ? record('?', 7) : record(campaign + ' '),
      );
    }
    const before = await bytes(root);
    await assert.rejects(plan.accept(), /changed/);
    assert.deepEqual(await bytes(root), before);
  }
});

void test('A Steam recovery keeps this machine’s mute and publishes no previous feats, presence or writes', async (t) => {
  const root = await folder(t, record('{', 7));
  await writeFile(
    join(root, 'sound.kv'),
    record(
      JSON.stringify({ version: 1, data: { music: false, effects: true } }),
      12,
    ),
  );
  const before = await bytes(root);
  const deliveries: string[] = [];
  const sdk = {
    user: { isLoggedOn: () => true },
    richPresence: { setRichPresence: () => true },
    achievements: {
      getAllAchievements: () => [],
      isAchievementUnlocked: (name: string) => deliveries.push(name),
    },
    stats: { getStatInt: (name: string) => deliveries.push(name) },
  };
  const account = new SteamCampaign(
    sdk,
    () => true,
    (name: string) => deliveries.push(name),
  );
  const files = account.observe(steamFiles(root));
  const { inspect, event, ipc } = mountDesktopProfile(files, {
    attach() {},
    activity: (name: string) => deliveries.push(name),
  });
  const plan = await inspect();
  assert.equal(plan.kind, 'backup');
  const kv = await plan.accept();
  assert.deepEqual(decodeSave(FURY_SAVE, (k) => kv.get(k)).value, {
    ...data,
    music: false,
  });
  assert.equal(kv.get('sound.kv'), null);
  ipc.emit('profile:ready', event);
  ipc.emit('profile:activity', event, 'boss', 16);
  assert.equal(kv.set(key, campaign), 'ok');
  account.publish();
  await new Promise((resolve) => setImmediate(resolve));
  await files.close();
  assert.deepEqual(deliveries, []);
  assert.deepEqual(await bytes(root), before);
});

void test('A retired Steam account or untrusted frame cannot accept a previous checkpoint', async (t) => {
  const root = await folder(t);
  const owner = { active: true };
  const account = new SteamCampaign(
    { user: { isLoggedOn: () => false } },
    () => owner.active,
    () => {},
  );
  const files = account.observe(steamFiles(root));
  const { inspect, event, handlers } = mountDesktopProfile(files);
  const plan = await inspect();
  assert.equal(plan.kind, 'backup');
  const other = { ...event, senderFrame: { ...event.senderFrame } };
  await assert.rejects(handlers.get('profile:previous')(other), /denied/);
  const pending = plan.accept();
  owner.active = false;
  await assert.rejects(pending, /unavailable/);
  assert.equal(
    (await files.commit({ key, text: campaign, revision: 20 })).status,
    'blocked',
  );
  await files.close();
});

void test('A campaign tombstone cannot substitute legacy progress or carry consent into a replaced frame', async (t) => {
  const root = await folder(t, record(null, 7));
  await writeFile(join(root, 'legacy.kv'), JSON.stringify(FURY_SAVE.fresh()));
  const { inspect, event } = mountDesktopProfile(localFiles(root));
  const offer = await inspect();
  assert.equal(offer.kind, 'backup');
  assert.equal(offer.level, 16);
  const selected = offer.accept();
  event.sender.mainFrame = { ...event.senderFrame };
  await assert.rejects(selected, /denied/);
});
