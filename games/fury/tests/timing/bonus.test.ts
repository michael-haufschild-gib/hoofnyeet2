import assert from 'node:assert/strict';
import test from 'node:test';
import { decodeSave, encodeSave } from '../../../../packages/core/src/index';
import { bankFuryRun, bankFuryTime, furyOutcome } from '../../src/progress';
import { defaultFurySave, FURY_SAVE } from '../../src/save/save';
import { furyClock } from '../../src/sim/clock';
import {
  DEMOLITION_GO,
  DEMOLITION_LIMIT,
  demolitionCall,
} from '../../src/sim/demolition';
import { createFury } from '../../src/sim/sim';
import { bossBout } from '../combat/late-cast';
import { playFury, stepOnce, standStill } from '../support/fury-bot';

function open() {
  const { s } = bossBout(14);
  const before = { ...defaultFurySave(), run: s.checkpoint };
  playFury(s, (now) => now.phase === 'travel');
  const won = bankFuryRun(before, s, false);
  playFury(s, (now) => now.phase === 'demolition');
  const start = furyClock(s);
  assert.deepEqual(won.run?.clock, start);
  assert.equal(start.levelTicks, 0);
  assert.equal(start.partial, true);
  return { s, won, start };
}

void test('the demolition cue counts three full seconds then shows GO for the first sixty playable ticks', () => {
  const { s, start } = open();
  const entry = s.step;
  for (const [elapsed, cue] of [
    [0, 'ready'],
    [65, 'ready'],
    [66, 3],
    [185, 3],
    [186, 2],
    [305, 2],
    [306, 1],
    [425, 1],
    [426, 0],
    [485, 0],
    [486, 'playing'],
    [5824, 'playing'],
    [5825, 'timeout'],
    [6364, 'timeout'],
    [6365, null],
  ] as const) {
    while (s.step - entry < elapsed) stepOnce(s);
    assert.equal(demolitionCall(s), cue, String(elapsed));
    const played = Math.max(0, Math.min(5400, elapsed - 425));
    assert.deepEqual(furyClock(s), {
      ...start,
      runTicks: start.runTicks + played,
    });
  }
});

void test('a live demolition adds elapsed ticks only to the run even if the player flees or starts over', () => {
  const { s, won, start } = open();
  for (let tick = 1; tick < DEMOLITION_GO; tick++) stepOnce(s);
  assert.deepEqual(furyClock(s), start);
  assert.equal(bankFuryTime(won, s), won);
  for (let tick = 0; tick < 123; tick++) stepOnce(s);
  const expected = { ...start, runTicks: start.runTicks + 123 };
  assert.deepEqual(furyClock(s), expected);
  const saved = bankFuryTime(won, s);
  assert.deepEqual(saved, { ...won, run: { ...won.run, clock: expected } });
  const restarted = createFury({
    seed: s.seed,
    resume: s.checkpoint,
    restarted: furyClock(s),
  });
  assert.equal(restarted.phase, 'demolition');
  assert.deepEqual(furyClock(restarted), expected);
  for (let tick = 1; tick < DEMOLITION_GO; tick++) stepOnce(restarted);
  assert.deepEqual(furyClock(restarted), expected);
  stepOnce(restarted);
  assert.deepEqual(furyClock(restarted), {
    ...expected,
    levelTicks: 0,
    runTicks: expected.runTicks + 1,
  });
});

for (const finish of [true, false]) {
  const name = finish ? 'a final contact' : 'a timeout';
  void test(`${name} charges demolition once, skips the result hold and resets only the new level`, () => {
    const { s, won, start } = open();
    const events = finish
      ? playFury(s, (now) => now.demolition?.damage === 144)
      : Array.from({ length: DEMOLITION_GO - 1 + DEMOLITION_LIMIT }, () =>
          stepOnce(s),
        ).flat();
    assert.equal(s.phase, 'demolition');
    const ticks = s.demolition?.ticks;
    if (!ticks) assert.fail('missing played time');
    assert.equal(ticks, finish ? 1066 : 5400);
    assert.equal(s.step - s.levelStep, 425 + ticks);
    assert.equal(demolitionCall(s), finish ? 'wrecked' : 'timeout');
    assert.deepEqual(events.map(furyOutcome).filter(Boolean), ['level']);
    const expected = { ...start, runTicks: start.runTicks + ticks };
    const paid = bankFuryRun(won, s, false);
    if (!won.run) assert.fail('missing entry');
    const { pending, ...next } = won.run;
    assert.equal(pending, 'demolition');
    assert.deepEqual(paid.run, { ...next, clock: expected });
    assert.equal(paid.demolition?.[0]?.ticks, finish ? ticks : undefined);
    assert.equal(bankFuryRun(paid, s, false), paid);
    const text = encodeSave(FURY_SAVE, paid);
    const cold = createFury({
      seed: s.seed,
      resume: decodeSave(FURY_SAVE, () => text).value.run,
    });
    const resultAt = s.step;
    const hold = playFury(s, (now) => now.phase === 'intro');
    assert.equal(s.step - resultAt, 540);
    assert.deepEqual(hold.map(furyOutcome).filter(Boolean), []);
    assert.deepEqual(s.checkpoint, cold.checkpoint);
    assert.deepEqual(furyClock(s), expected);
    const opened = s.step;
    standStill(s);
    assert.equal(s.phase, 'dead');
    const lost = bankFuryRun(paid, s, true);
    const levelTicks = s.step - opened;
    assert.deepEqual(lost.run?.clock, {
      ...expected,
      runTicks: expected.runTicks + levelTicks,
      levelTicks,
    });
    assert.equal(lost.run?.tries, 1);
    assert.equal(encodeSave(FURY_SAVE, paid), text);
  });
}
