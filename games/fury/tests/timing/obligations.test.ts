import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { decodeSave, encodeSave } from '../../../../packages/core/src/index';
import { bankFuryRun, bankFuryTime } from '../../src/progress';
import { defaultFurySave, FURY_SAVE, type FurySave } from '../../src/save/save';
import { furyClock } from '../../src/sim/clock';
import {
  DEMOLITION_DISPLAY,
  DEMOLITION_GO,
  DEMOLITION_LIMIT,
} from '../../src/sim/demolition';
import { retryNumber } from '../../src/sim/retry';
import { createFury, tapFury } from '../../src/sim/sim';
import { playFury, standStill, stepOnce } from '../support/fury-bot';
import { bossBout } from '../combat/late-cast';

const seed = 11;
function reopen(save: FurySave) {
  const text = encodeSave(FURY_SAVE, save);
  const { run } = decodeSave(FURY_SAVE, () => text).value;
  if (!run) assert.fail('missing entry');
  return createFury({ seed: run.seed, resume: run });
}

void test('a timed v18 milestone keeps its exact score, build and time without guessing that it owes a bonus', () => {
  const old = readFileSync(
    new URL('../fixtures/fury-save-v18.json', import.meta.url),
    'utf8',
  );
  const loaded = decodeSave(FURY_SAVE, () => old);
  assert.equal(loaded.from, 'migrated');
  assert.equal(loaded.version, 18);
  assert.deepEqual(loaded.value, JSON.parse(old).data);
  const entry = reopen(loaded.value);
  assert.equal(entry.phase, 'intro');
  assert.deepEqual(furyClock(entry), {
    runTicks: 52716,
    levelTicks: 0,
    partial: false,
  });
  assert.equal(JSON.parse(encodeSave(FURY_SAVE, loaded.value)).version, 20);
});

void test('resuming any part of a failed opening preserves the exact GO, first wave, machinery and next death', () => {
  const lost = createFury({ seed, perks: ['honk'] });
  standStill(lost);
  const bank = bankFuryRun(defaultFurySave(), lost, true);
  const full = createFury({ seed, resume: lost.checkpoint, retry: 'death' });
  for (let i = 0; i < 504; i++) stepOnce(full);
  assert.equal(full.phase, 'wave');
  const untilDeath = structuredClone(full);
  standStill(untilDeath);
  for (const spent of [0, 1, 143, 144, 145, 240, 264, 360, 361, 424, 503]) {
    const a = reopen(bank);
    for (let i = 0; i < spent; i++) stepOnce(a);
    const b = reopen(bankFuryTime(bank, a));
    assert.equal(b.goTick, 504 - spent);
    assert.equal(retryNumber(b), retryNumber(a));
    for (let i = spent; i < 504; i++) stepOnce(b);
    assert.equal(b.phase, 'wave');
    assert.equal(b.step - b.levelStep, 144);
    assert.deepEqual(furyClock(b), furyClock(full));
    assert.deepEqual(
      b.gadgets.map((g) => Math.round((g.next - b.time) * 120)),
      full.gadgets.map((g) => Math.round((g.next - full.time) * 120)),
    );
    standStill(b);
    assert.deepEqual(furyClock(b), furyClock(untilDeath));
  }
  const paid = reopen(bankFuryTime(bank, full));
  assert.equal(paid.goTick, undefined);
  assert.equal(paid.checkpoint.tries, 1);
});

void test('a later loss keeps the short reveal and remaining count through two successive reloads', () => {
  const live = createFury({ seed });
  const resume = {
    ...live.checkpoint,
    stop: 4,
    clock: { runTicks: 15000, levelTicks: 0, partial: false },
  };
  const lost = createFury({ seed, resume });
  standStill(lost);
  const before = { ...defaultFurySave(), run: resume };
  const bank = bankFuryRun(before, lost, true);
  const first = reopen(bank);
  assert.equal(first.goTick, 426);
  for (let i = 0; i < 186; i++) stepOnce(first);
  const midway = bankFuryTime(bank, first);
  const second = reopen(midway);
  assert.equal(second.goTick, 240);
  assert.equal(retryNumber(second), 2);
  for (let i = 0; i < 239; i++) stepOnce(second);
  const last = reopen(bankFuryTime(midway, second));
  assert.equal(last.goTick, 1);
  assert.equal(retryNumber(last), 1);
  stepOnce(last);
  assert.equal(retryNumber(last), 0);
  assert.equal(last.phase, 'wave');
  assert.equal(last.step - last.levelStep, 66);
  assert.equal(furyClock(last).runTicks, 15000 + lost.step + 426);
});

function trip() {
  const { s } = bossBout(14);
  const before = { ...defaultFurySave(), run: s.checkpoint };
  playFury(s, (n) => n.phase === 'travel');
  return { s, save: bankFuryRun(before, s, false) };
}

void test('travel, a partial wreck and Start Over all still owe one prop and keep the bill for every played tick', () => {
  const { save } = trip();
  const initial = reopen(save);
  assert.equal(initial.phase, 'demolition');
  assert.equal(initial.demolition?.target, 'trabant');
  for (let i = 1; i < DEMOLITION_GO; i++) stepOnce(initial);
  assert.equal(bankFuryTime(save, initial), save);
  assert.equal(initial.demolition?.ticks, 0);
  for (let i = 0; i < 60; i++) stepOnce(initial);
  const parked = bankFuryTime(save, initial);
  const resumed = reopen(parked);
  const restarted = createFury({
    seed: initial.seed,
    resume: initial.checkpoint,
    restarted: furyClock(initial),
  });
  for (const next of [resumed, restarted]) {
    assert.equal(next.phase, 'demolition');
    assert.deepEqual(next.perks, initial.perks);
    assert.equal(next.demolition?.ticks, 0);
    assert.equal(
      furyClock(next).runTicks,
      (save.run?.clock?.runTicks ?? 0) + 60,
    );
    tapFury(next, 1);
    for (let t = 1; t < DEMOLITION_GO; t++) stepOnce(next);
    assert.equal(next.demolition?.damage, 0);
    assert.equal(next.demolition?.ticks, 0);
    assert.deepEqual(furyClock(next), furyClock(initial));
    tapFury(next, -1);
    playFury(next, (n) => n.demolition?.damage === 144);
    assert.equal(next.step, 425 + 1066);
    assert.equal(next.demolition?.ticks, 1066);
    assert.equal(
      furyClock(next).runTicks,
      (save.run?.clock?.runTicks ?? 0) + 1126,
    );
    assert.equal(furyClock(next).levelTicks, 0);
  }
});

for (const result of ['wrecked', 'timeout'] as const) {
  void test(`leaving a ${result} receipt never reopens the prop or charges any of its display time`, () => {
    const { s, save } = trip();
    playFury(s, (n) => n.phase === 'demolition');
    if (result === 'timeout')
      for (let i = 0; i < DEMOLITION_GO - 1 + DEMOLITION_LIMIT; i++)
        stepOnce(s);
    else playFury(s, (n) => n.demolition?.damage === 144);
    const paid = bankFuryRun(save, s, false);
    assert.equal(paid.run?.pending, undefined);
    for (let i = 0; i <= DEMOLITION_DISPLAY; i++) {
      if (i === 0 || i >= DEMOLITION_DISPLAY - 1) {
        assert.equal(
          s.phase,
          i === DEMOLITION_DISPLAY ? 'intro' : 'demolition',
        );
        const after = reopen(bankFuryTime(paid, s));
        assert.equal(after.phase, 'intro');
        assert.deepEqual(furyClock(after), furyClock(s));
        assert.deepEqual(after.perks, s.perks);
      }
      if (i < DEMOLITION_DISPLAY) stepOnce(s);
    }
    assert.equal(s.phase, 'intro');
  });
}

void test('invalid or ineligible opening debts never create an unbounded wait or a bogus prop', () => {
  const lost = createFury({ seed });
  standStill(lost);
  const paid = bankFuryRun(defaultFurySave(), lost, true);
  for (const value of [0, 505, 1.5, -1, 'demolition', '360', true, {}]) {
    const parsed = FURY_SAVE.parse({
      ...paid,
      run: { ...paid.run, pending: value },
    });
    assert.equal(parsed.run?.pending, undefined);
    assert.deepEqual(parsed.run?.clock, paid.run?.clock);
  }
});
