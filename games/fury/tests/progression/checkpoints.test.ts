import assert from 'node:assert/strict';
import test from 'node:test';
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
  return bankFuryRun(defaultFurySave(), first, null, false);
}

void test('a second tab clearing or losing level two leaves the first level three award intact', () => {
  const before = clearFirst();
  const run = createFury({ seed, resume: before.run });
  playFury(run, (s) => s.phase === 'travel');
  const advanced = bankFuryRun(before, run, null, false);
  assert.equal(advanced.run?.stop, 2);
  assert.equal(advanced.run?.tally.coins, run.tally.coins);
  assert.equal(bankFuryRun(advanced, run, null, false), advanced);
  const late = createFury({ seed, resume: before.run });
  standStill(late);
  assert.equal(late.phase, 'dead');
  assert.equal(bankFuryRun(advanced, late, null, true), advanced);
  const daily = bankFuryRun(advanced, late, '2026-12-19', true);
  assert.equal(daily.run, advanced.run);
  assert.deepEqual(daily.daily, { day: '2026-12-19', score: late.tally.score });
  assert.equal(daily.runs, 1);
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
  const advanced = bankFuryRun(before, state, null, false);
  assert.equal(advanced.run?.stop, 2);
  assert.notDeepEqual(state.perks, late.perks);
  assert.equal(bankFuryRun(advanced, late, null, false), advanced);
  standStill(late);
  assert.equal(late.stop, 2);
  assert.equal(late.phase, 'dead');
  assert.equal(bankFuryRun(advanced, late, null, true), advanced);
  const current = createFury({ seed, resume: advanced.run });
  standStill(current);
  const death = bankFuryRun(advanced, current, null, true);
  assert.equal(death.run?.tries, 1);
  assert.equal(death.run?.tally.coins, advanced.run?.tally.coins);
  assert.equal(bankFuryRun(death, current, null, true), death);
  const again = createFury({ seed, resume: current.checkpoint });
  standStill(again);
  const second = bankFuryRun(death, again, null, true);
  assert.equal(second.run?.tries, 2);
  assert.equal(second.runs, 2);
});

void test('New can replace the chosen checkpoint on death even with the same seed but cannot replace a subsequent save', () => {
  const before = clearFirst();
  const fresh = createFury({ seed });
  standStill(fresh);
  const death = bankFuryRun(
    before,
    fresh,
    null,
    true,
    structuredClone(before.run),
  );
  assert.equal(death.run?.stop, 0);
  assert.equal(death.run?.tries, 1);
  assert.equal(bankFuryRun(before, fresh, null, true, null), before);
  assert.equal(bankFuryRun(death, fresh, null, true, before.run), death);
});

void test('an older level ten save acquires the free fridge before its first loss is banked', () => {
  const save = parseFurySave(
    JSON.stringify({ run: { seed, stop: 9, tally: {} } }),
  );
  const old = createFury({ seed, resume: save.run });
  standStill(old);
  const loss = bankFuryRun(save, old, null, true);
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
  const loss = bankFuryRun(value, old, null, true);
  assert.equal(loss.run?.tries, 1);
  assert.equal(loss.run?.tally.coins, 28);
  assert.deepEqual(loss.run?.perks, ['rubber']);
});

void test('a full store keeps a retry across a peer mute and a Daily score, then banks the next clear once', () => {
  const base = clearFirst();
  const key = FURY_SAVE.key;
  const kv = new FakeKv({ [key]: encodeSave(FURY_SAVE, base) });
  const life = new FakeLifecycle();
  const store = openStore(FURY_SAVE, kv, life);
  const play = createFury({ seed, resume: base.run });
  standStill(play);
  kv.writes = 'quota';
  assert.equal(
    store.commit(
      (save) => bankFuryRun(save, play, null, true),
      recoverFurySave,
    ),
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
  const next = bankFuryRun(combined, again, null, false);
  assert.equal(
    store.commit(
      (save) => bankFuryRun(save, again, null, false),
      recoverFurySave,
    ),
    'ok',
  );
  assert.equal(next.run?.stop, 2);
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
    store.commit(
      (save) => bankFuryRun(save, played, null, true),
      recoverFurySave,
    ),
    'blocked',
  );
  assert.equal(store.read().run?.tries, 1);
  const won = clearFirst();
  kv.writes = 'ok';
  kv.external(FURY_SAVE.key, encodeSave(FURY_SAVE, won));
  assert.deepEqual(store.read(), won);
  store.close();
});
