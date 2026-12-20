import assert from 'node:assert/strict';
import test from 'node:test';
import { createMobilePilot } from '../../../games/fury/scripts/players/mobile.mjs';
import { runMobileCareer } from '../../../games/fury/scripts/players/career.mjs';
import { furySim } from '../../../games/fury/src/sim/def.ts';
import { demolitionCall } from '../../../games/fury/src/sim/demolition.ts';
import {
  lessonWave,
  marchingSheep,
  releaseSpecial,
  specialFires,
} from '../../../games/fury/tests/combat/entrants.ts';

const trained = {
  seed: 11,
  participant: 2,
  cohort: 'speedrunner',
  pinch: true,
  moveMs: 200,
  rate: 8.5,
  slip: 0,
};

function owed(stop) {
  const fresh = furySim.create({ seed: trained.seed }, []);
  return { ...fresh.checkpoint, stop, pending: 'demolition' };
}

void test('a winning kick lifts on its own cadence between fights without a new press during the verdict', () => {
  const edges = [];
  const tour = runMobileCareer({
    ...trained,
    hz: 60,
    levels: 2,
    tries: 1,
    rate: undefined,
    slip: undefined,
    onEdge: (edge) => edges.push(edge),
  });
  const ko = tour.attempts[0].endTick;
  const last = edges.find((e) => e.tick === ko && e.down);
  const release = edges.find(
    (e) => e.tick >= ko && !e.down && e.hand === last.hand,
  );
  assert.equal(last.phase, 'boss');
  assert.equal(release.cancel, false);
  assert.equal(release.phase, 'clear');
  assert.ok(release.tick - ko >= 6);
  assert.deepEqual(
    edges.filter((e) => e.down && e.phase !== 'wave' && e.phase !== 'boss'),
    [],
  );
});

function yard(options) {
  const s = furySim.create({ seed: trained.seed, resume: owed(30) }, []);
  const taps = [];
  const pilot = createMobilePilot({
    ...trained,
    ...options,
    onEdge(edge) {
      if (edge.down) taps.push({ tick: edge.tick, cue: demolitionCall(s) });
    },
  });
  pilot.reset(s);
  let played;
  let finish;
  for (let t = 1; t <= 6600 && s.phase !== 'wave'; t++) {
    const events = [];
    const actions = pilot.sample(s, t);
    for (const edge of actions) assert.ok(edge === 'L' || edge === 'R');
    furySim.step(s, actions, events);
    pilot.observe(events);
    if (demolitionCall(s) === 'wrecked' && !finish) {
      finish = t;
      played = s.demolition.ticks;
    }
  }
  assert.equal(s.phase, 'wave');
  assert.equal(finish, 425 + played);
  return { taps, finish, played };
}

void test('a cold bonus waits for visible GO and stops both thumbs on the finish through the next intro', () => {
  for (const hz of [30, 60]) {
    const { taps, finish } = yard({ hz });
    assert.ok(taps.length >= 76);
    assert.ok(taps[0].tick > 426);
    assert.equal(taps.at(-1).tick, finish);
    assert.deepEqual([...new Set(taps.map((tap) => tap.cue))], [0, 'playing']);
  }
});

void test('a tired pair hits the same bonus panels more slowly while the first reaction stays the same', () => {
  const visit = (fatigue) =>
    yard({ cohort: 'regular', rate: 5, hz: 60, fatigue });
  const fresh = visit(0);
  const tired = visit(0.3);
  assert.equal(tired.taps[0].tick, fresh.taps[0].tick);
  assert.equal(tired.taps.length, fresh.taps.length);
  assert.ok(tired.played > fresh.played);
});

void test('a saved bonus finishes before the player checks Moves for the next fight', () => {
  const openings = [];
  const resume = owed(45);
  const tour = runMobileCareer({
    ...trained,
    hz: 60,
    guide: true,
    levels: 46,
    tries: 1,
    resume,
    onEntry: (entry) => openings.push(entry),
  });
  assert.equal(openings[0].tick, 0);
  assert.equal(openings[0].checkpoint.pending, 'demolition');
  assert.equal(tour.totals.lookups, 1);
  assert.equal(tour.clock.menuTaps, 5);
  assert.ok(tour.clock.menuDelay >= 1.4 * furySim.hz);
  assert.ok(tour.clock.phases.demolition > 425 + 540);
});

function visible(s) {
  const special = s.meter.special;
  return {
    phase: s.phase,
    stop: s.stop,
    grid: s.grid,
    tally: s.tally,
    meter: { special: special && { footwork: special.footwork } },
    get enemies() {
      throw new Error('Looked for an opponent');
    },
    get chart() {
      throw new Error('Read the wave');
    },
  };
}

function phrases(hz, chain, { gold = false, ...options } = {}) {
  const s = lessonWave(41);
  marchingSheep(s, 30, 1);
  if (gold) releaseSpecial(s);
  else s.tally.hits = 0;
  const plans = [];
  const fires = [];
  const pilot = createMobilePilot({
    ...trained,
    ...options,
    hz,
    chain,
    onPlan: ({ tick, index }) =>
      plans.push({ tick, index, active: !!s.meter.special }),
  });
  pilot.reset(s);
  for (let t = 1; t <= 600 && fires.length < 2; t++) {
    const events = [];
    furySim.step(s, pilot.sample(gold ? s : visible(s), t), events);
    pilot.observe(events);
    for (const e of specialFires(events))
      fires.push({
        tick: t,
        code: e.footwork?.code,
        overlap: !!s.meter.backing,
      });
  }
  return { plans, fires, totals: pilot.totals() };
}

void test('a rehearsed chain starts its next page during a visible POWER and launches it before the first ends', () => {
  for (const hz of [30, 60]) {
    const single = phrases(hz, false);
    const pair = phrases(hz, true);
    assert.deepEqual(single.fires[0], pair.fires[0]);
    assert.deepEqual(
      pair.fires.map((f) => f.code),
      ['LLRR.RR', 'LLRR.LL'],
    );
    assert.equal(single.plans[1].active, false);
    assert.equal(single.fires[1].overlap, false);
    assert.ok(pair.plans[1].tick - pair.fires[0].tick >= 20);
    assert.equal(pair.plans[1].active, true);
    assert.equal(pair.fires[1].overlap, true);
    assert.equal(pair.totals.chained, 1);
  }
});

void test('a chain player waits through an ordinary gold show before planning another page', () => {
  const run = phrases(60, true, { gold: true });
  assert.equal(run.plans[0].active, false);
  assert.ok(run.plans[0].tick > 84);
});

void test('a slower response delays the next page and chaining cannot unlock a second practiced move', () => {
  const wait = (delayMs) => {
    const { plans, fires } = phrases(30, true, { delayMs });
    return plans[1].tick - fires[0].tick;
  };
  assert.equal(wait(60), 36);
  assert.equal(wait(350), 72);
  const one = phrases(30, true, { knows: 0.01 });
  assert.deepEqual(
    one.plans.map((p) => p.index),
    [0],
  );
  assert.equal(one.totals.chained, 0);
  const enthusiast = phrases(30, true, { cohort: 'enthusiast' });
  assert.deepEqual(
    enthusiast.plans.map((p) => p.active),
    [false, false],
  );
});
