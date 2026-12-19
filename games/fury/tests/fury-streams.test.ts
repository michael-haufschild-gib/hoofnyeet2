import assert from 'node:assert/strict';
import test from 'node:test';
import { entryTime } from '../src/sim/chart/compose';
import { applyFury, type FuryAction } from '../src/sim/def';
import { stepGadgets } from '../src/sim/gear/gadgets';
import { composeEscort, createFury, stepFury } from '../src/sim/sim';
import { STEP } from '../src/sim/tuning';
import type { FuryState } from '../src/sim/types/types';
import { perfectBot } from './support/fury-bot';

/** What a level starts with: its mutators and its first wave, timed from the level's intro. */
interface LevelStart {
  stop: number;
  /** Steps from the intro to the first wave. */
  waveStep: number;
  muts: string[];
  /** Each charted attacker, its arrival as seconds after the intro, in spawn order. */
  chart: string[];
}

/** Rounds away the last bits, in which two clocks that started apart differ. */
const fixed = (seconds: number) => seconds.toFixed(9);

/** Steps `s` on (the perfect bot playing when `play`) until its level's first wave is charted. */
function levelStart(s: FuryState, play: boolean): LevelStart {
  const act = (action: FuryAction) => applyFury(s, action);
  const stop = s.stop;
  while (s.phase !== 'wave' || s.stop !== stop) {
    stepFury(s);
    s.events.length = 0;
    if (play) perfectBot(s, act);
  }
  const intro = s.levelStep * STEP;
  const chart = s.chart.map((note) =>
    JSON.stringify({
      ...note,
      at: fixed(note.at - intro),
      v: fixed(note.v),
      lead: note.lead === undefined ? undefined : fixed(note.lead),
    }),
  );
  return {
    stop,
    waveStep: s.step - s.levelStep,
    muts: [...s.muts],
    chart,
  };
}

/** Restage the same checkpoint on its original clock and on Again's. */
function openingAt(seed: number, stop: number, start: number) {
  const resume = { ...createFury({ seed }).checkpoint, stop };
  const s = createFury({ seed, resume });
  s.step = start;
  s.levelStep = start;
  s.time = start * STEP;
  s.since = s.time;
  s.grid.zero += s.time;
  const startOfLevel = levelStart(s, false);
  return {
    startOfLevel,
    order: s.chart.map((note) => [note.actor, note.side]),
    entries: s.chart.map((note) => fixed(entryTime(note) - s.levelStep * STEP)),
  };
}

void test('ghost and twin arrivals tied with the opposite lane keep their spawn order on Again', () => {
  const first = openingAt(1000, 36, 0);
  assert.equal(first.startOfLevel.waveStep, 66);
  assert.deepEqual(openingAt(1000, 36, 22440), first);
  assert.deepEqual(openingAt(1000, 36, 151557), first);
  assert.equal(first.entries[55], first.entries[56]);
  assert.deepEqual(first.order.slice(55, 57), [
    ['ghost', -1],
    ['bones', 1],
  ]);
  assert.equal(first.entries[69], first.entries[70]);
  assert.deepEqual(first.order.slice(69, 71), [
    ['ghost', -1],
    ['foreMan', 1],
  ]);
  const twins = openingAt(1043, 27, 0);
  assert.deepEqual(openingAt(1043, 27, 7208), twins);
  assert.equal(twins.entries[24], twins.entries[25]);
  assert.deepEqual(twins.order.slice(24, 26), [
    ['partyPrinter', 1],
    ['stamp', -1],
  ]);
  for (const [seed, stop, clock] of [
    [1014, 36, 22440],
    [1014, 36, 151557],
    [1042, 20, 28672],
    [1042, 27, 7208],
    [1049, 28, 82955],
    [1049, 21, 91036],
  ] as const) {
    assert.deepEqual(openingAt(seed, stop, clock), openingAt(seed, stop, 0));
  }
});

void test('an ordinary Continue and a death count-in preserve the same chart, lanes and level-relative opening tick', () => {
  for (const [seed, stop] of [
    [11, 0],
    [48, 4],
    [11, 24],
    [1000, 36],
    [1043, 27],
  ] as const) {
    const resume = { ...createFury({ seed }).checkpoint, stop, tries: 2 };
    const again = createFury({ seed, resume, retry: 'death' });
    const keep = createFury({ seed, resume });
    assert.deepEqual(levelStart(again, false), levelStart(keep, false));
    assert.equal(again.step - keep.step, 360);
  }
});

/** A deep copy of plain JSON state. */
const copy = <T>(from: T): T => JSON.parse(JSON.stringify(from));

/** Plays the rest of the level `s` is on with the perfect bot. */
function finishLevel(s: FuryState) {
  const act = (action: FuryAction) => applyFury(s, action);
  const stop = s.stop;
  while (s.stop === stop && s.phase !== 'dead') {
    stepFury(s);
    s.events.length = 0;
    perfectBot(s, act);
  }
}

void test('a run played on and the same run resumed at each checkpoint start levels 1 to 8 of seeds 11, 2024 and 90210 with the same mutators and the same first wave on the same step', () => {
  for (const seed of [11, 2024, 90210]) {
    const played = createFury({ seed });
    for (let level = 0; level < 8; level += 1) {
      const resume = copy(played.checkpoint);
      const onwards = levelStart(played, true);
      const resumed = levelStart(createFury({ seed, resume }), false);
      const label = 'seed ' + seed + ' level ' + (level + 1);
      assert.equal(onwards.stop, level, label);
      assert.ok(onwards.chart.length >= 5, label + ': a wave of 5 or more');
      assert.deepEqual(resumed, onwards, label);
      finishLevel(played);
      assert.equal(played.stop, level + 1, label + ' was not cleared');
    }
  }
});

void test('levelStep holds the step of each level intro in a run played on, and 0 in a run resumed at a level', () => {
  const s = createFury({ seed: 2024 });
  assert.equal(s.levelStep, 0);
  const intros: [step: number, levelStep: number][] = [];
  const act = (action: FuryAction) => applyFury(s, action);
  while (s.stop < 3) {
    stepFury(s);
    for (const ev of s.events)
      if (ev.type === 'phase' && ev.phase === 'intro')
        intros.push([s.step, s.levelStep]);
    s.events.length = 0;
    perfectBot(s, act);
  }
  assert.equal(intros.length, 3);
  for (const [step, levelStep] of intros) assert.equal(levelStep, step);
  const resumed = createFury({ seed: 2024, resume: s.checkpoint });
  assert.equal(resumed.stop, 3);
  assert.equal(resumed.levelStep, 0);
});

/** Plays seed 2024 with the perfect bot until `until` holds. */
function playUntil(until: (s: FuryState) => boolean) {
  const s = createFury({ seed: 2024 });
  const act = (action: FuryAction) => applyFury(s, action);
  while (!until(s)) {
    stepFury(s);
    s.events.length = 0;
    perfectBot(s, act);
  }
  return s;
}

/** A copy of `s` at `step` in a level whose intro was at `levelStep`. */
function stepsIn(s: FuryState, step: number, levelStep: number): FuryState {
  return { ...copy(s), step, levelStep };
}

void test('a boss escort charted 500 steps after the intro is the same whether the intro was at step 1000 or at step 0, and another 600 steps after it', () => {
  const boss = playUntil((s) => s.phase === 'boss' && s.stop === 1);
  const escort = (step: number, levelStep: number) => {
    const s = stepsIn(boss, step, levelStep);
    s.chart.length = 0;
    composeEscort(s);
    assert.ok(s.chart.length >= 3, 'an escort of 3 or more');
    return JSON.stringify(s.chart);
  };
  assert.equal(escort(1500, 1000), escort(500, 0));
  assert.notEqual(escort(1600, 1000), escort(500, 0));
});

void test('three frogs dropped 500 steps after the intro land on the same attackers whether the intro was at step 1000 or at step 0, and on others 600 steps after it', () => {
  const queue = playUntil(
    (s) => s.enemies.filter((e) => e.d >= 300 && e.d <= 700).length >= 4,
  );
  const frogs = (step: number, levelStep: number) => {
    const s = stepsIn(queue, step, levelStep);
    s.phase = 'wave';
    s.gadgets = [{ id: 'frog', level: 3, next: 0 }];
    s.strikes = [];
    stepGadgets(s);
    assert.equal(s.strikes.length, 3, 'three frogs');
    return JSON.stringify(s.strikes);
  };
  assert.equal(frogs(1500, 1000), frogs(500, 0));
  assert.notEqual(frogs(1600, 1000), frogs(500, 0));
});
