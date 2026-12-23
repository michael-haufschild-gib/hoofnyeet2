import assert from 'node:assert/strict';
import { readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { setImmediate as idle } from 'node:timers/promises';
import { steamCampaignFixture } from '../apps/desktop/tests/steam-service.mjs';
import {
  CAMPAIGN_ACHIEVEMENTS,
  CAMPAIGN_PROGRESS,
  campaignAwards,
  restoreCampaignFeats,
} from '../apps/desktop/main/awards.mjs';
import { bankFuryRun } from '../games/fury/src/progress';
import { FURY_SAVE } from '../games/fury/src/save/save';
import { blankFury } from '../games/fury/src/sim/fresh';
import { awardFeats, FEATS } from '../games/fury/src/sim/gear/feats';
import { decodeSave, encodeSave } from '../packages/core/src/index';
import type { ProfileRecord } from '../packages/platform/src/index';

function counters() {
  const grants: string[] = [];
  const notices: [string, number, number][] = [];
  const stats: Record<string, number> = {};
  const awards = campaignAwards({
    unlocked: async () => false,
    progress: async (name: string, value: number, max: number) => {
      notices.push([name, value, max]);
      return true;
    },
    unlock: async (name: string) => {
      grants.push(name);
      return true;
    },
    getStat: async () => 0,
    setStat: async (name: string, value: number) => {
      stats[name] = value;
      return true;
    },
  });
  return { awards, grants, stats, notices };
}

void test('every saved rap sheet feat unlocks its own stable desktop API name even without any other feat', async () => {
  assert.equal(FURY_SAVE.version, 20);
  assert.equal(FEATS.length, 25);
  assert.equal(Object.isFrozen(CAMPAIGN_ACHIEVEMENTS), true);
  assert.deepEqual(
    Object.keys(CAMPAIGN_ACHIEVEMENTS).sort(),
    FEATS.map(({ id }) => id).sort(),
  );
  for (const { id } of FEATS) {
    const { awards, grants, stats } = counters();
    const save = { ...FURY_SAVE.fresh(), feats: [id] };
    assert.equal(awards.offer(encodeSave(FURY_SAVE, save)), true);
    assert.equal(await awards.flush(), true);
    assert.deepEqual(grants, ['ACH_' + id.toUpperCase()]);
    assert.deepEqual(stats, {});
    const fresh = FURY_SAVE.fresh();
    const merged = restoreCampaignFeats(
      encodeSave(FURY_SAVE, fresh),
      [{ apiName: grants[0], unlocked: true }],
      true,
    );
    const restored = decodeSave(FURY_SAVE, () => merged);
    assert.deepEqual(restored.value, { ...fresh, feats: [id] });
  }
});

void test('the first banked boss win awards only the earned feats and the four durable campaign counters', async () => {
  const { awards, grants, stats } = counters();
  const state = blankFury({ seed: 11 });
  state.phase = 'travel';
  state.rank = 'S';
  state.tally.bosses = 1;
  state.tally.kills = 7;
  state.tally.bestCombo = 6;
  state.tally.score = 501;
  awardFeats(state, true);
  const banked = bankFuryRun({ ...FURY_SAVE.fresh(), kills: 12 }, state, false);
  const text = encodeSave(FURY_SAVE, banked);
  const restored = restoreCampaignFeats(
    text,
    [{ apiName: 'ACH_MILLION', unlocked: true }],
    true,
  );
  const before = decodeSave(FURY_SAVE, () => text).value;
  const after = decodeSave(FURY_SAVE, () => restored).value;
  assert.deepEqual(after, { ...before, feats: [...before.feats, 'million'] });
  assert.equal(awards.offer(text), true);
  assert.equal(await awards.flush(), true);
  assert.deepEqual(grants.sort(), ['ACH_FLAWLESS', 'ACH_PASTE']);
  assert.deepEqual(stats, {
    STAT_KILLS: 19,
    STAT_BEST_COMBO: 6,
    STAT_BEST_SCORE: 501,
    STAT_LEVELS_CLEARED: 1,
  });
});

void test('the three exact Steam progress ranges report a live personal best only on its first halfway crossing', async () => {
  const thresholds = [
    { id: 'fifty', max: 50, value: 25 },
    { id: 'carpal', max: 150, value: 83 },
    { id: 'million', max: 1_000_000, value: 500_001 },
  ];
  assert.deepEqual(CAMPAIGN_PROGRESS, {
    fifty: ['STAT_BEST_COMBO', 0, 50],
    carpal: ['STAT_BEST_COMBO', 0, 150],
    million: ['STAT_BEST_SCORE', 0, 1_000_000],
  });
  for (const { id, max, value } of thresholds) {
    const feat = FEATS.find((entry) => entry.id === id);
    if (!feat) assert.fail('Missing feat ' + id);
    const state = blankFury({ seed: 11 });
    state.phase = 'travel';
    state.tally.bosses = 1;
    const field = id === 'million' ? 'score' : 'bestCombo';
    const { awards, notices } = counters();
    const save = FURY_SAVE.fresh();
    awards.offer(encodeSave(FURY_SAVE, save));
    for (const number of [max / 2 - 1, value, value + 1, max - 1, max]) {
      state.tally[field] = number;
      assert.equal(feat.done(state, false), number === max);
      state.tally.hits = state.tally.bestCombo;
      awardFeats(state, true);
      const banked = bankFuryRun(save, state, false);
      awards.offer(encodeSave(FURY_SAVE, banked), 'live');
      assert.equal(await awards.flush(), true);
    }
    assert.deepEqual(notices, [['ACH_' + id.toUpperCase(), value, max]]);
  }
});

void test('a confirmed empty desktop account can restore unlocked feats without inventing campaign values or changing sound', () => {
  const rows = [
    { apiName: 'ACH_MILLION', unlocked: true },
    { apiName: 'ACH_FUTURE', unlocked: true },
    { apiName: 'ACH_PASTE', unlocked: false },
  ];
  const sound = { music: false, effects: true };
  const local = JSON.stringify({ version: 20, data: sound });
  for (const text of [null, local]) {
    assert.equal(restoreCampaignFeats(text, rows, true), text);
    assert.equal(restoreCampaignFeats(text, rows, false, 'empty'), text);
    assert.equal(
      restoreCampaignFeats(text, rows.slice(1), true, 'empty'),
      text,
    );
    const restored = restoreCampaignFeats(text, rows, true, 'empty');
    const data = { feats: ['million'], ...(text ? sound : {}) };
    assert.deepEqual(JSON.parse(restored), { version: 20, data });
    assert.deepEqual(decodeSave(FURY_SAVE, () => restored).value, {
      ...FURY_SAVE.fresh(),
      ...data,
    });
    const { awards } = counters();
    assert.equal(awards.offer(restored), false);
  }
  for (const text of [
    '',
    '{',
    'null',
    '{}',
    JSON.stringify({ version: 19, data: sound }),
    JSON.stringify({ version: 21, data: sound }),
    JSON.stringify({ version: 20, data: sound, unknown: true }),
    JSON.stringify({ version: 20, data: { ...sound, best: 0 } }),
    JSON.stringify({ version: 20, data: { music: true } }),
    JSON.stringify({ version: 20, data: { ...sound, music: 1 } }),
    JSON.stringify({ version: 20, data: { ...sound, effects: null } }),
  ])
    assert.equal(restoreCampaignFeats(text, rows, true, 'empty'), text);
});

async function restoreCrown(t: TestContext, muted: boolean) {
  const f = steamCampaignFixture(t);
  if (muted) {
    const text = JSON.stringify({
      version: 1,
      data: { music: false, effects: true },
    });
    await writeFile(
      join(f.folder, 'sound.kv'),
      JSON.stringify({ format: 1, revision: 11, text }),
    );
  }
  f.data.unlocked.set('ACH_CROWN', true);
  f.data.unlocked.set('ACH_UNKNOWN', true);
  f.data.unlocked.set('ACH_TOURIST', false);
  const rows: ProfileRecord[] = await f.files.load();
  const row = rows.find((item) => item.key === FURY_SAVE.key);
  assert.ok(row?.text);
  const raw = JSON.parse(row.text);
  assert.equal(raw.version, FURY_SAVE.version);
  const save = FURY_SAVE.parse(raw.data);
  assert.deepEqual(save, {
    ...FURY_SAVE.fresh(),
    music: !muted,
    feats: ['crown'],
  });
  assert.equal(row.revision, muted ? 11 : 0);
  await idle();
  assert.deepEqual(await readdir(f.folder), muted ? ['sound.kv'] : []);
  assert.deepEqual(f.events('award'), []);
  assert.deepEqual(f.events('toast'), []);
  return raw.data;
}

void test('Steam restores only the earned crown when the account has no campaign', async (t) => {
  assert.deepEqual(await restoreCrown(t, false), { feats: ['crown'] });
});

void test('Steam adds the earned crown to local sound settings without inventing a run', async (t) => {
  assert.deepEqual(await restoreCrown(t, true), {
    effects: true,
    feats: ['crown'],
    music: false,
  });
});
