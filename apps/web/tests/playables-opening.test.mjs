import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ProfileMirror } from '@kiln/platform';
import {
  readPlayablesCloud,
  PLAYABLES_CAMPAIGN_VERSION,
} from '../src/playables/cloud.ts';

const boot = 'kiln:boot';
const progress = 'hoof-and-yeet:fury';
const controls = progress + ':keyboard';
const marker = (clean) =>
  JSON.stringify({ version: 1, data: { clean, token: null, crashes: 0 } });
const campaign = JSON.stringify({
  version: PLAYABLES_CAMPAIGN_VERSION,
  data: { best: 14030 },
});
const preferences = JSON.stringify({ version: 2, data: {} });

function portal() {
  const calls = [];
  let saved = '';
  return {
    calls,
    async loadData() {
      calls.push('read');
      return saved;
    },
    async saveData(data) {
      calls.push('write');
      saved = data;
    },
    current() {
      return saved;
    },
    resume(data) {
      saved = data;
    },
  };
}

async function open(game) {
  const slot = await readPlayablesCloud(game);
  assert.equal(slot.status, 'ready');
  const profile = new ProfileMirror(slot.writer, slot.records, {
    writable: [progress, boot, controls],
    readOnly: [progress + ':v1'],
  });
  return { slot, profile };
}

void test('a rejected response that looks empty cannot replace a saved career on startup, crash tracking or reload', async () => {
  const game = portal();
  const { profile } = await open(game);
  profile.set(boot, marker(true));
  assert.equal(await profile.drain(), true);
  profile.set(boot, marker(false));
  assert.equal(await profile.drain(), true);
  assert.deepEqual(game.calls, ['read']);
  assert.equal(profile.get(boot), marker(false));
  assert.equal(game.current(), '');
  game.resume('earlier player data');
  const again = await readPlayablesCloud(game);
  assert.equal(again.status, 'protected');
  assert.equal(game.current(), 'earlier player data');
});

void test('the first campaign or key change confirms an empty slot and carries the latest boot marker exactly once', async () => {
  for (const [key, text] of [
    [progress, campaign],
    [controls, preferences],
  ]) {
    const game = portal();
    const { profile } = await open(game);
    profile.set(boot, marker(false));
    await profile.drain();
    profile.set(boot, marker(true));
    await profile.drain();
    profile.set(key, text);
    assert.equal(await profile.drain(), true);
    assert.deepEqual(game.calls, ['read', 'read', 'write']);
    const data = JSON.parse(game.current()).records;
    assert.deepEqual(
      data.find((row) => row.key === key),
      { key, text, revision: 3 },
    );
    assert.deepEqual(
      data.find((row) => row.key === boot),
      { key: boot, text: marker(true), revision: 2 },
    );
    profile.set(boot, marker(false));
    assert.equal(await profile.drain(), true);
    assert.deepEqual(game.calls, ['read', 'read', 'write', 'write']);
    assert.equal((await open(game)).profile.get(key), text);
  }
});

void test('an older campaign found before the first real save blocks every late write even after another empty reply', async () => {
  const game = portal();
  const earned = await open(game);
  earned.profile.set(progress, campaign);
  assert.equal(await earned.profile.drain(), true);
  const prior = game.current();
  game.resume('');
  const { profile, slot } = await open(game);
  profile.set(boot, marker(true));
  await profile.drain();
  game.resume(prior);
  profile.set(controls, preferences);
  assert.equal(await profile.drain(), false);
  assert.equal(game.current(), prior);
  assert.equal(slot.recovered(), true);
  const count = game.calls.length;
  game.resume('');
  profile.set(boot, marker(false));
  profile.set(progress, campaign);
  assert.equal(await profile.drain(), false);
  assert.equal(game.calls.length, count);
  game.resume(prior);
  const recovered = await open(game);
  assert.equal(recovered.profile.get(progress), campaign);
  assert.equal(recovered.profile.get(controls), null);
});

void test('a failed first save check never dispatches the draft until a fresh read and an explicit retry', async () => {
  const game = portal();
  const { profile } = await open(game);
  const read = game.loadData.bind(game);
  game.loadData = () => Promise.reject();
  profile.set(progress, campaign);
  assert.equal(await profile.drain(), false);
  assert.equal(game.current(), '');
  game.loadData = read;
  assert.equal(await profile.drain(), true);
  assert.deepEqual(game.calls, ['read', 'read', 'write']);
  assert.equal((await open(game)).profile.get(progress), campaign);
});

void test('reopening a slot while its first save is still checking cannot write from the prior session', async () => {
  const game = portal();
  const { writer } = await readPlayablesCloud(game);
  const pending = Promise.withResolvers();
  const entered = Promise.withResolvers();
  const read = game.loadData.bind(game);
  game.loadData = () => {
    entered.resolve();
    return pending.promise;
  };
  const job = writer.commit({ key: progress, text: campaign, revision: 1 });
  await Promise.race([entered.promise, job]);
  game.loadData = read;
  const later = readPlayablesCloud(game);
  pending.resolve('');
  assert.deepEqual(await job, { revision: 1, status: 'blocked' });
  assert.equal((await later).records[0].revision, 0);
  assert.equal(game.current(), '');
});

void test('the first player edit needs a second empty string even if the SDK replies without a value', async () => {
  for (const recovered of [undefined, null, false, 0, ' ']) {
    const game = portal();
    const { profile } = await open(game);
    game.loadData = async () => recovered;
    profile.set(progress, campaign);
    assert.equal(await profile.drain(), false);
    assert.equal(game.current(), '');
    assert.deepEqual(game.calls, ['read']);
  }
});
