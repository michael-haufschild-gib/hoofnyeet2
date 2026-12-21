import assert from 'node:assert/strict';
import test from 'node:test';
import { Runner } from '../../../packages/core/src/index.ts';
import { ManualClock } from '../../../packages/testkit/src/index.ts';
import { runMobileCareer } from '../../../games/fury/scripts/players/career.mjs';
import { createMobilePilot } from '../../../games/fury/scripts/players/mobile.mjs';
import { mobilePerson } from '../../../games/fury/scripts/players/people.mjs';
import { MobilePacing } from '../../../games/fury/scripts/players/rotate.mjs';
import { MobileThumbs } from '../../../games/fury/scripts/players/thumbs.mjs';
import { furySim } from '../../../games/fury/src/sim/def.ts';
import { FOOTWORK } from '../../../games/fury/src/sim/footwork.ts';
import {
  lessonWave,
  marchingSheep,
  specialFires,
} from '../../../games/fury/tests/combat/entrants.ts';

const defaults = {
  seed: 11,
  participant: 89,
  cohort: 'enthusiast',
  rate: 8,
  hz: 30,
  slip: 0,
  sight: 'feel',
  fromMemory: true,
};

function ring() {
  const s = lessonWave(46);
  s.tally.hits = 0;
  marchingSheep(s, 30, 1);
  return s;
}

function stampedLaunch(hz, order, gap) {
  const s = ring();
  const clock = new ManualClock();
  const runner = new Runner(furySim, s, { clock, stall: 'play-on' });
  const player = mobilePerson({ ...defaults, hz, stamped: true });
  const edges = [];
  const hands = new MobileThumbs(
    player,
    () => 0.5,
    (e) => edges.push(e),
  );
  const pads = 'LLPRPR' + order + 'S';
  const times = [100, 300, 561, 730, 930, 1130, 1380, 1380 + gap, 1625];
  let index = 0;
  const codes = [];
  for (let tick = 1; tick <= 216; tick++) {
    hands.advance(tick);
    while ((times[index] * furySim.hz) / 1000 <= tick) {
      const due = (times[index] * furySim.hz) / 1000;
      assert.equal(hands.press(pads[index++], 'phrase', false, due), true);
    }
    for (const action of hands.actions) runner.input(action, edges.at(-1).ms);
    if (tick % player.frame === 0) {
      clock.ms = (tick * 1000) / furySim.hz;
      runner.frame((_tick, events) => {
        codes.push(...specialFires(events).map((fire) => fire.footwork?.code));
      });
    }
  }
  const hits = edges.filter((e) => e.down);
  assert.equal(hits.length, 9);
  assert.equal(runner.dropped, 0);
  assert.ok(Math.abs(hits[7].ms - hits[6].ms - gap) < 1e-6);
  return codes;
}

void test('physical SP timestamps at 33 and 33.01 ms in the same step produce opposite third-page results at every display rate', () => {
  for (const hz of [30, 40, 60, 120]) {
    for (const order of ['SP', 'PS']) {
      assert.deepEqual(stampedLaunch(hz, order, 33), ['LLRR.LLR']);
      assert.deepEqual(stampedLaunch(hz, order, 33.01), []);
    }
  }
});

function play(options, ticks = 1700) {
  const s = ring();
  const plans = [],
    fires = [],
    presses = [];
  const pilot = createMobilePilot({
    ...defaults,
    ...options,
    onPlan: (plan) => plans.push({ ...plan, load: pilot.totals().load }),
    onEdge: (edge) => {
      if (edge.down) presses.push(edge);
    },
  });
  pilot.reset(s);
  for (let tick = 1; tick <= ticks; tick++) {
    const events = [];
    const visible = {
      phase: s.phase,
      stop: s.stop,
      grid: s.grid,
      tally: s.tally,
      meter: {
        special: s.meter.special,
        get resting() {
          throw new Error('Read the hidden recovery list');
        },
      },
      get enemies() {
        throw new Error('Aimed at an enemy');
      },
    };
    furySim.step(s, pilot.sample(visible, tick), events);
    pilot.observe(events);
    for (const fire of specialFires(events)) fires.push(fire.footwork?.code);
  }
  return { plans, fires, presses, stats: pilot.totals() };
}

void test('a rehearsed pair waits for the slower thumb and lets the enthusiast land the third page between display samples', () => {
  for (const hz of [30, 60]) {
    const trial = play({ hz, paced: true });
    assert.ok(trial.fires.includes(FOOTWORK[2].code));
    assert.ok(trial.plans.every((p) => p.tick % (120 / hz) === 0));
    assert.ok(trial.presses.some((e) => e.tick % (120 / hz) !== 0));
    assert.equal(trial.stats.observed, 0);
    assert.equal(trial.stats.lookups, 0);
    const last = [null, null];
    for (const edge of trial.presses) {
      const prior = last[edge.hand];
      if (prior) {
        const floor = prior.pad === edge.pad ? 166 : 240;
        assert.ok(edge.ms - prior.ms >= floor - 1e-6);
      }
      last[edge.hand] = edge;
    }
  }
});

void test('the old frame policy keeps its input grid and stamps alone cannot prepare the second thumb', () => {
  const prior = play({});
  const timed = play({ stamped: true });
  assert.ok(prior.presses.every((e) => e.tick % 4 === 0));
  assert.ok(timed.presses.some((e) => e.tick % 4 !== 0));
  for (const trial of [prior, timed]) {
    assert.deepEqual(
      trial.plans.slice(0, 5).map((p) => p.index),
      [0, 1, 2, 2, 2],
    );
    assert.deepEqual(trial.fires, ['LLRR.LL', 'LLRR.RR']);
  }
});

void test('two silent attempts at the only known opener send the fallible player back to ordinary kicks', () => {
  const run = play({ knows: 0.01, paced: true, slip: 1 });
  assert.deepEqual(
    run.plans.map((p) => p.index),
    [0, 0],
  );
  assert.equal(run.stats.slips, 2);
  assert.equal(run.stats.correct, 0);
  assert.equal(run.stats.diversions, 1);
  assert.equal(
    run.presses
      .filter((e) => e.context === 'phrase')
      .map((e) => e.pad)
      .join(''),
    'LLPSRLPS',
  );
  assert.ok(run.presses.filter((e) => e.context === 'mash').length >= 6);
});

void test('a delayed same-thumb change on page five preserves the separate final P then S', () => {
  const trial = play({ paced: true }, 2200);
  const page = trial.plans.find((plan) => plan.index === 4);
  const taps = trial.presses.filter((e) => e.tick >= page.tick).slice(0, 8);
  assert.equal(taps.map((e) => e.pad).join(''), 'LLPPRLPS');
  assert.ok(taps[7].ms - taps[6].ms > 33);
  assert.deepEqual(
    trial.fires.slice(0, 5),
    FOOTWORK.slice(0, 5).map((f) => f.code),
  );
});

void test('a missed pair twice favors a short practiced page on Again and releases the pair at the next door', () => {
  const pages = new MobilePacing();
  pages.enter(45);
  pages.seen(4);
  pages.seen(0);
  assert.equal(pages.silence(2), false);
  assert.equal(pages.choose(5, 2, []), 2);
  assert.equal(pages.silence(2), true);
  pages.enter(45);
  assert.equal(pages.choose(5, 2, []), 0);
  const resting = [FOOTWORK[0].code];
  assert.equal(pages.choose(5, 2, resting), 4);
  assert.equal(pages.choose(1, 2, resting), -1);
  pages.enter(46);
  assert.equal(pages.choose(5, 2, []), 2);
});

void test('paced play refuses arrivals and hidden recovery timers and leaves the two casual controls intact', () => {
  const paced = { ...defaults, paced: true };
  for (const sight of ['rings', 'ideal'])
    assert.throws(() => createMobilePilot({ ...paced, sight }), /feel/);
  assert.throws(() => createMobilePilot({ ...paced, adapt: true }), /fallback/);
  for (const cohort of ['supercasual', 'regular']) {
    assert.deepEqual(
      play({ cohort }),
      play({ cohort, paced: true, chain: true }),
    );
  }
});

void test('a paced runner can follow the first visible act once then lets the next show play out', () => {
  const runner = { cohort: 'speedrunner', pinch: true, chain: true };
  const old = play(runner);
  const trial = play({ ...runner, paced: true });
  assert.deepEqual(
    old.plans.slice(0, 3).map((p) => p.chained),
    [false, true, true],
  );
  assert.deepEqual(
    trial.plans.slice(0, 3).map((p) => p.chained),
    [false, true, false],
  );
  assert.equal(trial.fires[0], FOOTWORK[1].code);
  assert.ok(trial.plans[2].tick > old.plans[2].tick);
  for (const plan of trial.plans.filter((p) => p.chained))
    assert.ok(plan.load < 0.8);
});

void test('a runner enters the first POWER lesson with the same earned checkpoint before and after enabling recovery', () => {
  function opener(paced) {
    const career = runMobileCareer({
      participant: 72,
      hz: 30,
      seed: 41887,
      cohort: 'speedrunner',
      levels: 20,
      fromMemory: true,
      pinch: true,
      chain: true,
      paced,
    });
    const first = career.attempts.find((a) => a.level === 20);
    return { door: first.door, tick: first.startTick };
  }
  assert.deepEqual(opener(true), opener(false));
});
