import test from 'node:test';
import assert from 'node:assert/strict';
import { awardSave } from './award-save.mjs';
import { readFile, readdir, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setImmediate as idle } from 'node:timers/promises';
import { steamDirectory } from '../../main/profile.mjs';
import { steamFiles } from '../../main/cloud.mjs';
import {
  steamCampaignFixture,
  primarySteamUser,
  secondSteamUser,
} from '../steam-service.mjs';

const key = 'hoof-and-yeet:fury';
function sample(revision, feats = ['paste'], kills = 37) {
  const data = {
    feats,
    kills,
    bestCombo: 8,
    best: 5820,
    bestWorlds: 3,
    music: false,
    effects: true,
  };
  return { key, revision, text: JSON.stringify({ version: 20, data }) };
}

void test('two neighboring Steam IDs never share a campaign, a device preference or the offline directory', async (t) => {
  const f = steamCampaignFixture(t);
  const sibling = steamDirectory(f.offline, secondSteamUser);
  assert.equal(f.folder, join(f.offline, '../steam', primarySteamUser));
  assert.equal(sibling, join(f.offline, '../steam', secondSteamUser));
  await f.files.load();
  assert.deepEqual(await f.files.commit(sample(1)), {
    status: 'ok',
    revision: 1,
  });
  const second = steamFiles(sibling);
  const rows = await second.load();
  assert.equal(rows.find((row) => row.key === key).text, null);
  await second.close();
  for (const invalid of [
    Number(primarySteamUser),
    '0',
    '0076561198012345678',
    '../offline',
    primarySteamUser + '/..',
    '18446744073709551616',
  ])
    assert.throws(() => steamDirectory(f.offline, invalid), /account/);
  await symlink(
    f.offline,
    join(f.offline, '../steam/76561198012345680'),
    'junction',
  );
  assert.throws(() => steamDirectory(f.offline, '76561198012345680'), /Unsafe/);
});

void test('a rejected write and a restored save cannot grant achievements for a checkpoint that failed to commit', async (t) => {
  const f = steamCampaignFixture(t);
  await f.files.load();
  const path = join(f.folder, 'progress.kv');
  const next = sample(5);
  await writeFile(
    path,
    JSON.stringify({ format: 1, revision: next.revision, text: next.text }),
  );
  assert.equal(
    (await f.files.commit(sample(1, ['tourist']))).status,
    'blocked',
  );
  await idle();
  assert.deepEqual(f.events('award'), []);
  assert.deepEqual(f.events('stat'), []);
  const saved = JSON.parse(await readFile(path, 'utf8'));
  assert.equal(saved.text, next.text);
});

void test('a real offline campaign backfills its own four stats and one feat on reconnect without duplicating the next checkpoint', async (t) => {
  const f = steamCampaignFixture(t);
  f.data.online = false;
  f.win.emit('focus');
  await f.files.load();
  assert.equal((await f.files.commit(sample(1))).status, 'ok');
  await idle();
  assert.deepEqual(f.events('award'), []);
  f.data.online = true;
  f.win.emit('focus');
  await idle();
  assert.deepEqual(f.events('award'), [['award', 'ACH_PASTE']]);
  assert.deepEqual(Object.fromEntries(f.data.scores), {
    STAT_KILLS: 37,
    STAT_BEST_COMBO: 8,
    STAT_BEST_SCORE: 5820,
    STAT_LEVELS_CLEARED: 3,
  });
  assert.equal((await f.files.commit(sample(2))).status, 'ok');
  await idle();
  assert.equal(f.events('award').length, 1);
  assert.equal(f.events('stat').length, 4);
});

void test('Steam backfills the view of a restored campaign without writing to disk or unlocking it again', async (t) => {
  const f = steamCampaignFixture(t);
  const path = join(f.folder, 'progress.kv');
  const { revision, text } = sample(5, []);
  const original = JSON.stringify({ format: 1, revision, text });
  await writeFile(path, original);
  f.data.unlocked.set('ACH_UNTOUCHED', true);
  const rows = await f.files.load();
  const current = rows.find((row) => row.key === key);
  assert.deepEqual(JSON.parse(current.text).data.feats, ['untouched']);
  assert.equal(await readFile(path, 'utf8'), original);
  await idle();
  assert.deepEqual(f.events('award'), []);
});

void test('a slow client cannot hold launch or deliver the first player’s pending unlock to a different user', async (t) => {
  const f = steamCampaignFixture(t);
  const delayed = Promise.withResolvers();
  f.sdk.achievements.getAllAchievements = () => delayed.promise;
  f.sdk.achievements.isAchievementUnlocked = () =>
    delayed.promise.then(() => false);
  const rows = await f.files.load();
  assert.equal(rows.find((row) => row.key === key).text, null);
  await f.files.commit(sample(1));
  await idle();
  f.data.steamId = secondSteamUser;
  delayed.resolve([{ apiName: 'ACH_UNTOUCHED', unlocked: true }]);
  await idle();
  assert.deepEqual(f.events('award'), []);
  assert.deepEqual(f.events('stat'), []);
});

async function interruptedRead(t, retire) {
  const f = steamCampaignFixture(t);
  const held = Promise.withResolvers();
  const io = [];
  const durable = sample(6, ['paste'], 651);
  const files = f.client.observe({
    load() {
      io.push('load');
      return held.promise;
    },
    async commit(job) {
      io.push('write');
      return { status: 'ok', revision: job.revision };
    },
    async close() {
      io.push('close');
    },
  });
  const inFlight = files.load();
  await idle();
  await retire(f, files);
  held.resolve([durable]);
  await assert.rejects(inFlight, /profile unavailable/i);
  await assert.rejects(files.load(), /profile unavailable/i);
  assert.deepEqual(await files.commit(sample(7)), {
    status: 'blocked',
    revision: 7,
  });
  await idle();
  assert.deepEqual(f.events('award'), []);
  assert.deepEqual(f.events('stat'), []);
  return io;
}

void test('an account switch rejects a pending Steam profile read and blocks further access', async (t) => {
  const io = await interruptedRead(t, ({ data }) => {
    data.steamId = secondSteamUser;
  });
  assert.deepEqual(io, ['load']);
});

void test('Steam shutdown rejects a pending profile read and blocks further access', async (t) => {
  const io = await interruptedRead(t, ({ client }) => client.close());
  assert.deepEqual(io, ['load']);
});

void test('closing a Steam writer rejects its pending read without reopening the profile', async (t) => {
  const io = await interruptedRead(t, (_, files) => files.close());
  assert.deepEqual(io, ['load', 'close']);
});

void test('an accepted disk revision finishes in the original folder after a switch without reporting the old score', async (t) => {
  const f = steamCampaignFixture(t);
  const pending = Promise.withResolvers();
  const accepted = Promise.withResolvers();
  const disk = steamFiles(f.folder);
  await disk.load();
  const files = f.client.observe({
    async commit(job) {
      accepted.resolve();
      await pending.promise;
      return disk.commit(job);
    },
    close: disk.close,
  });
  const job = sample(1, ['paste'], 571);
  const saved = files.commit(job);
  await accepted.promise;
  f.data.steamId = secondSteamUser;
  f.win.emit('focus');
  pending.resolve();
  assert.deepEqual(await saved, { revision: 1, status: 'ok' });
  await files.close();
  const stored = JSON.parse(
    await readFile(join(f.folder, 'progress.kv'), 'utf8'),
  );
  assert.equal(JSON.parse(stored.text).data.kills, 571);
  const next = steamFiles(steamDirectory(f.offline, secondSteamUser));
  const rows = await next.load();
  await next.close();
  assert.equal(rows.find((row) => row.key === key).text, null);
  await idle();
  for (const name of ['stat', 'award', 'clear'])
    assert.deepEqual(f.events(name), []);
});

void test('an unconverted legacy slot still reaches the game even when a new Steam achievement is available', async (t) => {
  const f = steamCampaignFixture(t);
  const text = JSON.stringify({ feats: ['paste'], best: 47 });
  await writeFile(join(f.folder, 'legacy.kv'), text);
  f.data.unlocked.set('ACH_CROWN', true);
  const rows = await f.files.load();
  assert.equal(rows.find((row) => row.key === key).text, null);
  assert.equal(rows.find((row) => row.key === key + ':v1').text, text);
  assert.deepEqual(await readdir(f.folder), ['legacy.kv']);
});

function combo(revision, bestCombo) {
  return { key, revision, text: awardSave({ bestCombo }) };
}

void test('a saved halfway combo gets a single Steam notification and a repeated device write leaves it alone', async (t) => {
  const f = steamCampaignFixture(t);
  await f.files.load();
  for (const [i, n] of [10, 25, 26, 31].entries()) {
    assert.equal((await f.files.commit(combo(i + 1, n))).status, 'ok');
    await idle();
  }
  assert.deepEqual(f.events('toast'), [['toast', 'ACH_FIFTY', 25, 50]]);
  assert.equal(f.data.scores.get('STAT_BEST_COMBO'), 31);
  assert.deepEqual(f.events('award'), []);
});

async function delayedProgress(t, limit, switchAccount = false) {
  const f = steamCampaignFixture(t);
  await f.files.load();
  assert.equal((await f.files.commit(combo(1, 10))).status, 'ok');
  await idle();
  const held = Promise.withResolvers();
  let consulted = '';
  f.sdk.achievements.getAchievementProgressLimitsInt = (name) => {
    consulted = name;
    return held.promise;
  };
  assert.equal((await f.files.commit(combo(2, 25))).status, 'ok');
  await idle();
  assert.equal(consulted, 'ACH_FIFTY');
  if (switchAccount) f.data.steamId = secondSteamUser;
  held.resolve(limit === null ? null : { minProgress: 0, maxProgress: limit });
  await idle();
  assert.equal(f.data.scores.get('STAT_BEST_COMBO'), 25);
  const stored = JSON.parse(
    await readFile(join(f.folder, 'progress.kv'), 'utf8'),
  );
  assert.equal(JSON.parse(stored.text).data.bestCombo, 25);
  return f.events('toast');
}

void test('a missing Steam progress range suppresses the halfway toast and preserves the score', async (t) => {
  assert.deepEqual(await delayedProgress(t, null), []);
});

void test('a Steam goal of 75 instead of 50 suppresses the halfway toast and preserves the score', async (t) => {
  assert.deepEqual(await delayedProgress(t, 75), []);
});

void test('switching Steam accounts during a progress check keeps the score and drops the old toast', async (t) => {
  assert.deepEqual(await delayedProgress(t, 50, true), []);
});
