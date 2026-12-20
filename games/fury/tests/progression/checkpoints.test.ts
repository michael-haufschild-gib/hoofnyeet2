import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  nextSpecial,
  redeemSpecial,
  specialCharge,
} from '../../src/sim/combat/charge';
import { checkpointOf } from '../../src/sim/fresh';
import { decodeSave, encodeSave } from '../../../../packages/core/src/index';
import { openStore } from '../../../../packages/platform/src/index';
import { FakeKv, FakeLifecycle } from '../../../../packages/testkit/src/index';
import {
  bankFuryRun,
  holdsFuryCheckpoint,
  recoverFurySave,
} from '../../src/progress';
import {
  defaultFurySave,
  FURY_SAVE,
  FURY_SAVE_KEY,
  parseFurySave,
} from '../../src/save/save';
import { choosePerk, createFury } from '../../src/sim/sim';
import {
  perfectBot,
  playFury,
  recordFury,
  standStill,
} from '../support/fury-bot';

const seed = 2641;

function clearFirst() {
  const first = createFury({ seed });
  playFury(first, (s) => s.phase === 'travel');
  assert.equal(first.phase, 'travel');
  return bankFuryRun(defaultFurySave(), first, false);
}

void test('a second tab clearing or losing level two leaves the first level three award intact', () => {
  const before = clearFirst();
  const run = createFury({ seed, resume: before.run });
  playFury(run, (s) => s.phase === 'travel');
  const advanced = bankFuryRun(before, run, false);
  assert.equal(advanced.run?.stop, 2);
  assert.equal(advanced.run?.tally.coins, run.tally.coins);
  assert.equal(bankFuryRun(advanced, run, false), advanced);
  const late = createFury({ seed, resume: before.run });
  standStill(late);
  assert.equal(late.phase, 'dead');
  assert.equal(bankFuryRun(advanced, late, true), advanced);
  assert.equal(advanced.runs, 0);
  assert.equal(advanced.daily, null);
});

void test('a campaign death after a version two migration preserves the historical Daily score through reload', () => {
  const legacy = readFileSync(
    new URL('../fixtures/fury-save-v2.json', import.meta.url),
    'utf8',
  );
  const { value } = decodeSave(FURY_SAVE, () => legacy);
  const run = createFury({ seed: 11, resume: value.run });
  standStill(run);
  assert.equal(run.phase, 'dead');
  const loss = bankFuryRun(value, run, true);
  const saved = decodeSave(FURY_SAVE, () => encodeSave(FURY_SAVE, loss)).value;
  assert.deepEqual(saved.daily, { day: '2026-12-16', score: 42800 });
  assert.equal(saved.runs, 4);
  assert.equal(saved.run?.tries, 2);
  assert.equal(saved.run?.stop, 8);
});

void test('different loot on the same level cannot replace a newer pick, while Continue and Again count each death once', () => {
  const before = clearFirst();
  const { state } = recordFury(
    { seed, resume: before.run },
    perfectBot,
    (s) => s.phase === 'pick',
  );
  const late = structuredClone(state);
  choosePerk(state, 0);
  choosePerk(late, 1);
  const advanced = bankFuryRun(before, state, false);
  assert.equal(advanced.run?.stop, 2);
  assert.notDeepEqual(state.perks, late.perks);
  assert.equal(bankFuryRun(advanced, late, false), advanced);
  standStill(late);
  assert.equal(late.stop, 2);
  assert.equal(late.phase, 'dead');
  assert.equal(bankFuryRun(advanced, late, true), advanced);
  const current = createFury({ seed, resume: advanced.run });
  standStill(current);
  const death = bankFuryRun(advanced, current, true);
  assert.equal(death.run?.tries, 1);
  assert.equal(death.run?.tally.coins, advanced.run?.tally.coins);
  assert.equal(bankFuryRun(death, current, true), death);
  const again = createFury({ seed, resume: current.checkpoint });
  standStill(again);
  const second = bankFuryRun(death, again, true);
  assert.equal(second.run?.tries, 2);
  assert.equal(second.runs, 2);
});

void test('New can replace the chosen checkpoint on death even with the same seed but cannot replace a subsequent save', () => {
  const before = clearFirst();
  const fresh = createFury({ seed });
  standStill(fresh);
  const replacing = { stop: 0, previous: structuredClone(before.run) };
  const death = bankFuryRun(before, fresh, true, replacing);
  assert.equal(death.run?.stop, 0);
  assert.equal(death.run?.tries, 1);
  assert.equal(
    bankFuryRun(before, fresh, true, { stop: 0, previous: null }),
    before,
  );
  assert.equal(bankFuryRun(death, fresh, true, replacing), death);
});

void test('an older level ten save acquires the free fridge before its first loss is banked', () => {
  const save = parseFurySave(
    JSON.stringify({ run: { seed, stop: 9, tally: {} } }),
  );
  const old = createFury({ seed, resume: save.run });
  standStill(old);
  const loss = bankFuryRun(save, old, true);
  assert.equal(loss.run?.tries, 1);
  assert.deepEqual(loss.run?.perks, ['fridge']);
});

void test('the first death on a migrated level one with no previous tries keeps its earned coins and perk', () => {
  const legacy = JSON.stringify({
    run: { seed, stop: 0, tries: 0, perks: ['rubber'], tally: { coins: 28 } },
  });
  const { value } = decodeSave(FURY_SAVE, (key) =>
    key === FURY_SAVE_KEY ? legacy : null,
  );
  const old = createFury({ seed, resume: value.run });
  assert.equal(holdsFuryCheckpoint(value.run, old.checkpoint), true);
  standStill(old);
  const loss = bankFuryRun(value, old, true);
  assert.equal(loss.run?.tries, 1);
  assert.equal(loss.run?.tally.coins, 28);
  assert.deepEqual(loss.run?.perks, ['rubber']);
});

void test('a full store keeps a retry across a peer mute and a legacy Daily score, then banks the next clear once', () => {
  const base = clearFirst();
  const key = FURY_SAVE.key;
  const kv = new FakeKv({ [key]: encodeSave(FURY_SAVE, base) });
  const life = new FakeLifecycle();
  const store = openStore(FURY_SAVE, kv, life);
  const play = createFury({ seed, resume: base.run });
  standStill(play);
  kv.writes = 'quota';
  assert.equal(
    store.commit((save) => bankFuryRun(save, play, true), recoverFurySave),
    'quota',
  );
  const retry = store.read();
  assert.equal(retry.run?.tries, 1);
  const muted = { ...base, music: false };
  kv.external(key, encodeSave(FURY_SAVE, muted));
  assert.deepEqual(store.read(), { ...retry, music: false });
  const daily = { day: '2026-12-19', score: 101 };
  const peer = {
    ...muted,
    daily,
    coins: muted.coins + 1,
    runs: muted.runs + 1,
  };
  kv.stored.set(key, encodeSave(FURY_SAVE, peer));
  life.emit('restored');
  const combined = {
    ...retry,
    music: false,
    daily,
    coins: retry.coins + 1,
    runs: retry.runs + 1,
  };
  assert.deepEqual(store.read(), combined);
  const again = createFury({ seed, resume: retry.run });
  playFury(again, (s) => s.phase === 'travel');
  kv.writes = 'ok';
  const next = bankFuryRun(combined, again, false);
  assert.equal(
    store.commit((save) => bankFuryRun(save, again, false), recoverFurySave),
    'ok',
  );
  assert.equal(next.run?.stop, 2);
  assert.deepEqual(next.daily, daily);
  assert.deepEqual(decodeSave(FURY_SAVE, (k) => kv.get(k)).value, next);
  store.close();
});

void test('after a refused first death, a real checkpoint change wins over the in-memory retry', () => {
  const kv = new FakeKv();
  const store = openStore(FURY_SAVE, kv, new FakeLifecycle());
  const played = createFury({ seed });
  standStill(played);
  kv.writes = 'blocked';
  assert.equal(
    store.commit((save) => bankFuryRun(save, played, true), recoverFurySave),
    'blocked',
  );
  assert.equal(store.read().run?.tries, 1);
  const won = clearFirst();
  kv.writes = 'ok';
  kv.external(FURY_SAVE.key, encodeSave(FURY_SAVE, won));
  assert.deepEqual(store.read(), won);
  store.close();
});

function fifthV13() {
  const file = readFileSync(
    new URL('../fixtures/fury-save-v13.json', import.meta.url),
    'utf8',
  );
  const restored = decodeSave(FURY_SAVE, () => file);
  if (restored.from !== 'migrated' || !restored.value.run)
    assert.fail('Missing version thirteen run');
  assert.equal(restored.version, 13);
  return { save: restored.value, entry: restored.value.run };
}

void test('a migrated fifth level keeps the original gold and Rage until a loss, including through pause and title', () => {
  const { save, entry } = fifthV13();
  const seed = entry.seed;
  const s = createFury({ seed, resume: entry });
  assert.equal(s.meter.rage, 0.9643999999999993);
  assert.equal(specialCharge(s), 5);
  assert.equal(s.tally.score, 230270);
  const restarted = createFury({ seed, resume: s.checkpoint });
  assert.deepEqual(restarted.checkpoint, entry);
  assert.equal(specialCharge(restarted), 5);
  standStill(s);
  assert.equal(s.phase, 'dead');
  const moved = { ...save, run: { ...entry, rage: 0.37 } };
  assert.equal(bankFuryRun(moved, s, true), moved);
  const loss = bankFuryRun(save, s, true);
  const saved = decodeSave(FURY_SAVE, () => encodeSave(FURY_SAVE, loss));
  assert.equal(saved.from, 'current');
  assert.equal(saved.value.run?.rage, undefined);
  assert.equal(saved.value.run?.tally.forfeitedAt, 65);
  const again = createFury({ seed, resume: s.checkpoint, retry: 'death' });
  const fromTitle = createFury({ seed, resume: saved.value.run });
  assert.deepEqual(fromTitle.checkpoint, again.checkpoint);
  assert.equal(specialCharge(fromTitle), 0);
  assert.equal(fromTitle.meter.rage, 0);
  assert.equal(fromTitle.tally.lastSpecial, undefined);
  assert.equal(fromTitle.tally.score, 230270);
  assert.equal(fromTitle.tally.hits, 65);
  assert.deepEqual(fromTitle.perks, entry.perks);
  assert.equal(again.goTick, 426);
  assert.equal(fromTitle.goTick, 426);
  assert.equal(nextSpecial(again), nextSpecial(s));
  standStill(again);
  const second = bankFuryRun(loss, again, true);
  assert.equal(second.run?.tries, 2);
  assert.equal(second.run?.tally.forfeitedAt, 65);
});

void test('after a death the next five new connections survive travel and pay once without counting an old kick', () => {
  const { entry } = fifthV13();
  const seed = entry.seed;
  const resume = {
    ...entry,
    tries: 1,
    auto: { weapon: 'chipper' as const, copy: false },
    tally: {
      ...entry.tally,
      deaths: 1,
      carriedKicks: 6,
      lastSpecial: { atHit: 59, uses: 4 },
    },
  };
  const retried = createFury({ seed, resume, retry: 'death' });
  assert.equal(specialCharge(retried), 0);
  assert.equal(retried.tally.carriedKicks, undefined);
  assert.deepEqual(retried.tally.lastSpecial, resume.tally.lastSpecial);
  assert.equal(retried.meter.armed, true);
  assert.equal(retried.meter.weapon, 'chipper');
  retried.tally.hits += 3;
  retried.meter.rage = 0.4;
  const run = checkpointOf(retried, 'next');
  const save = encodeSave(FURY_SAVE, { ...defaultFurySave(), run });
  const carry = decodeSave(FURY_SAVE, () => save).value.run;
  assert.deepEqual(carry, run);
  const next = createFury({ seed, resume: carry });
  assert.equal(next.meter.rage, 0.4);
  assert.equal(specialCharge(next), 3);
  next.tally.hits += 1;
  assert.equal(specialCharge(next), 4);
  next.tally.hits += 1;
  assert.equal(specialCharge(next), 5);
  assert.equal(redeemSpecial(next, next.tally.hits), true);
  assert.equal(redeemSpecial(next, next.tally.hits), false);
  assert.deepEqual(next.tally.lastSpecial, { uses: 5, atHit: 70 });
  assert.equal(next.tally.forfeitedAt, undefined);
  assert.equal(specialCharge(next), 0);
  assert.equal(specialCharge(retried), 3);
});

void test('a failed crossing to the laser never wastes its debut on a forfeited bank', () => {
  const { entry } = fifthV13();
  for (const stop of [18, 19]) {
    const seed = entry.seed;
    const resumed = createFury({ seed, resume: { ...entry, stop } });
    assert.equal(nextSpecial(resumed), 'dung');
    standStill(resumed);
    assert.equal(resumed.phase, 'dead');
    const retry = createFury({
      seed,
      resume: resumed.checkpoint,
      retry: 'death',
    });
    assert.equal(specialCharge(retry), 0);
    const crossing =
      stop === 18 ? checkpointOf(retry, 'next') : retry.checkpoint;
    const persisted = encodeSave(FURY_SAVE, {
      ...defaultFurySave(),
      run: crossing,
    });
    const resume = decodeSave(FURY_SAVE, () => persisted).value.run;
    const laser = createFury({ seed, resume });
    assert.equal(laser.stop, 19);
    assert.equal(laser.tally.orbitalAt, 0);
    assert.equal(nextSpecial(laser), 'orbital');
    assert.equal(specialCharge(laser), 0);
  }
});

void test('forged or obsolete forfeitures never conceal the charge after a paid hit', () => {
  for (const [deaths, forfeitedAt] of [
    [0, 12],
    [1, 0],
    [1, 9],
    [1, 10],
    [1, 19],
    [1, 11.5],
    [1, '12'],
  ]) {
    const tally = {
      deaths,
      forfeitedAt,
      hits: 18,
      lastSpecial: { uses: 1, atHit: 10 },
    };
    const resume = parseFurySave(
      JSON.stringify({ run: { tally, stop: 10 } }),
    ).run;
    const s = createFury({ seed: 11, resume });
    assert.equal(s.tally.forfeitedAt, undefined);
    assert.equal(specialCharge(s), 8);
  }
});
