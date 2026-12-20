import assert from 'node:assert/strict';
import test from 'node:test';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import type { FuryState } from '../../src/sim/types/types';
import { playButtons } from '../combat/entrants';

function shop(stop: number, wait: number, beans = false) {
  const previous = createFury({
    seed: 11,
    perks: beans ? ['beans'] : ['fridge', 'honk', 'sheepish'],
  });
  const resume = { ...previous.checkpoint, stop: stop - 1 };
  const s = createFury({ seed: 11, resume });
  s.step = 106189;
  s.time = s.step * STEP;
  s.phase = 'pick';
  s.tally.combo = 4;
  s.crewAt = s.time + 3;
  if (beans) s.pony.beansAt = s.time + 4;
  s.offer = ['heavy', 'beater', 'spikes'];
  for (let tick = 0; tick < wait; tick++) playButtons(s);
  playButtons(s, { pick: 0 });
  for (let tick = 1; tick < 216; tick++) playButtons(s);
  assert.equal(s.phase, 'intro');
  assert.equal(s.stop, stop);
  assert.equal(s.tally.combo, 4);
  return s;
}

function openings(s: FuryState) {
  return s.gadgets.map((g) => [
    g.id,
    g.level,
    Math.round(g.next / STEP) - s.levelStep,
  ]);
}

function firstTurn(s: FuryState) {
  for (let tick = 1; tick <= 1500; tick++) {
    const t = s.step - s.levelStep;
    const leg = (t - 66) % 30 === 0 ? 'L' : 'R';
    const events =
      t >= 66 && (t - 66) % 15 === 0 ? playButtons(s, leg) : playButtons(s);
    const fired = events.find((e) => e.type === 'gadget');
    if (fired) return [t + 1, fired.id];
  }
  return null;
}

for (const stop of [19, 24]) {
  void test(`level ${stop + 1} starts the same crew rotation after a short or long shop, Continue or the Again count`, () => {
    const live = shop(stop, 0);
    const late = shop(stop, 2400);
    const resume = live.checkpoint;
    assert.deepEqual(late.checkpoint, resume);
    const fresh = createFury({ seed: 11, resume });
    const again = createFury({
      seed: 11,
      resume: { ...resume, tries: 1 },
      retry: 'death',
    });
    const expected = [
      ['sheepish', 1, 600],
      ['honk', 1, 240],
      ['fridge', 1, 672],
    ];
    if (stop === 24) expected.push(['frog', 1, 708]);
    for (const s of [fresh, again, live, late]) {
      assert.deepEqual(openings(s), expected);
      assert.equal(s.crewAt, undefined);
      assert.deepEqual(
        firstTurn(s),
        stop === 19 ? [672, 'fridge'] : [600, 'sheepish'],
      );
    }
  });
}

void test('Bean Propulsion can turn the same opening miss into a shove after a quick pick, a delay or Continue', () => {
  const quick = shop(19, 0, true);
  const resumed = createFury({ seed: quick.seed, resume: quick.checkpoint });
  for (const s of [resumed, shop(19, 720, true), quick]) {
    for (let t = 0; t < 66; t++) playButtons(s);
    const events = playButtons(s, 'L');
    assert.equal(events.filter((e) => e.type === 'beans').length, 1);
    assert.equal(s.tally.whiffs, 0);
  }
});
