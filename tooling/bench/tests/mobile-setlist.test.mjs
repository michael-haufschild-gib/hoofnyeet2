import assert from 'node:assert/strict';
import test from 'node:test';
import { createMobilePilot } from '../../../games/fury/scripts/players/mobile.mjs';
import { mobilePerson } from '../../../games/fury/scripts/players/people.mjs';
import { mobilePhrase } from '../../../games/fury/scripts/players/phrases.mjs';
import { furySim } from '../../../games/fury/src/sim/def.ts';
import { FOOTWORK } from '../../../games/fury/src/sim/footwork.ts';
import {
  lessonWave,
  marchingSheep,
} from '../../../games/fury/tests/combat/entrants.ts';

const trained = {
  seed: 11,
  participant: 2,
  cohort: 'speedrunner',
  sight: 'ideal',
  setlist: true,
  sameMs: 166,
  moveMs: 240,
  hz: 60,
  tempo: 'title',
  slip: 0,
};

void test('a runner can count three even boxes on two fast beats, keep song tempo through 172 or keep the title pulse', () => {
  const times = (tempo, bpm) => {
    const person = mobilePerson({ ...trained, hz: 60, tempo });
    return mobilePhrase(0, 0, 60 / bpm, person, () => 0.5, 0).notes.map(
      (n) => n.at,
    );
  };
  assert.deepEqual(times('ride', 180), [0, 26, 54, 80]);
  assert.deepEqual(times('live', 180), [0, 20, 40, 60]);
  assert.deepEqual(times('title', 180), [0, 22, 46, 68]);
  assert.deepEqual(times('ride', 172), [0, 20, 42, 62]);
  assert.deepEqual(times('ride', 120), [0, 30, 60, 90]);
  assert.throws(() => mobilePerson({ ...trained, tempo: 'perfect' }), /tempo/);
});

function hear(s, pilot, tick, fired) {
  const events = [];
  furySim.step(s, pilot.sample(s, tick), events);
  pilot.observe(events);
  for (const e of events)
    if (e.type === 'special' && e.stage === 'fire')
      fired.push(e.footwork?.code);
}

function rehearsal(options = {}) {
  const plans = [];
  const pilot = createMobilePilot({
    ...trained,
    ...options,
    onPlan: (p) => plans.push(p.index + 1),
  });
  let tick = 0;
  return (level, count = 1, resting = []) => {
    const s = lessonWave(level);
    s.tally.hits = 0;
    s.meter.resting = resting.map((n) => ({
      code: FOOTWORK[n - 1].code,
      ticks: 1600,
    }));
    marchingSheep(s, 30, 1);
    pilot.reset(s);
    const fired = [];
    plans.length = 0;
    for (let i = 0; i < 1800 && plans.length < count; i++) {
      hear(s, pilot, ++tick, fired);
    }
    pilot.release();
    return { plans: [...plans], fired };
  };
}

void test('a setlist player saves the second score for level 41 openings after earning and practicing it', () => {
  assert.deepEqual(rehearsal()(19).plans, []);
  assert.deepEqual(rehearsal()(20).plans, [1]);
  assert.deepEqual(rehearsal()(40).plans, [1]);
  assert.deepEqual(rehearsal()(41, 2), { plans: [2, 1], fired: ['LLRR.RR'] });
  assert.deepEqual(rehearsal()(41, 1, [2]).plans, [1]);
  assert.deepEqual(rehearsal({ knows: 0.01 })(41).plans, [1]);
  assert.deepEqual(rehearsal({ knows: 0 })(41).plans, []);
  assert.deepEqual(rehearsal({ cohort: 'supercasual' })(41).plans, []);
});

void test('a missed setlist advances one page while Again restores the opening bookmark', () => {
  const play = rehearsal({ slip: 1 });
  assert.deepEqual(play(41, 4).plans, [2, 1, 3, 4]);
  assert.deepEqual(play(41, 3).plans, [2, 1, 3]);
  assert.deepEqual(play(42, 2).plans, [2, 3]);
});

void test('the fifth score borrows fifty milliseconds from the rest without shifting the first or last stroke', () => {
  const plain = mobilePerson({ ...trained, setlist: false });
  const practiced = mobilePerson(trained);
  const score = (person) =>
    mobilePhrase(
      4,
      0,
      0.45,
      person,
      () => 0.5,
      0,
      () => 0.5,
    ).notes;
  const a = score(plain);
  const b = score(practiced);
  assert.deepEqual(
    a.map((n) => n.pad),
    b.map((n) => n.pad),
  );
  assert.deepEqual(
    a.map((n, i) => n.at - b[i].at),
    [0, 0, 0, 6, 6, 6, 6, 0],
  );
});

void test('a pinched 30 Hz pair lets the left thumb lead YEET and SPECIAL lead POWER', () => {
  const person = mobilePerson({
    ...trained,
    hz: 30,
    setlist: false,
    pinch: true,
  });
  const score = (n) =>
    mobilePhrase(
      n - 1,
      0,
      0.45,
      person,
      () => 0.5,
      0,
      () => 0.5,
    ).notes;
  const pads = (n) =>
    score(n)
      .map((note) => note.pad)
      .join('');
  assert.equal(pads(4), 'LLPRLRPS');
  assert.equal(pads(5), 'LLPPRLPS');
  assert.equal(pads(3), 'LLPRPRSPS');
  assert.equal(score(5)[3].space, 32);
  assert.equal(score(5)[4].space, undefined);
  assert.equal(person.setlist, true);
});

void test('the fifth score leaves a gap after a late POWER at 30 Hz and lands both halves of the pair', () => {
  const edges = [];
  const play = rehearsal({ hz: 30, pinch: true, onEdge: (e) => edges.push(e) });
  const take = play(46, 2, [1, 2, 3, 4]);
  assert.deepEqual(take, { plans: [5, 6], fired: ['LLRR.RX'] });
  const taps = edges.filter((e) => e.down && e.context === 'phrase');
  assert.ok(taps[3].tick - taps[2].tick >= 32);
  assert.equal(taps[3].pad, 'P');
  assert.equal(taps[4].pad, 'R');
  const lift = edges.find(
    (e) => !e.down && e.hand === 0 && e.tick > taps[3].tick,
  );
  assert.ok(lift.tick > taps[4].tick);
});

void test('a rehearsed route from memory opens the same way at level 101 and never charges a Pause lookup', () => {
  const route = (fromMemory) => {
    const plans = [];
    const pilot = createMobilePilot({
      ...trained,
      fromMemory,
      onPlan: (p) => plans.push(p.index + 1),
    });
    const s = lessonWave(101);
    s.tally.hits = 0;
    marchingSheep(s, 30, 1);
    pilot.reset(s);
    const fired = [];
    for (let i = 1; i <= 1200 && plans.length < 2; i++)
      hear(s, pilot, i, fired);
    return { lookups: pilot.totals().lookups, plans };
  };
  assert.deepEqual(route(false), { lookups: 1, plans: [2, 1] });
  assert.deepEqual(route(true), { lookups: 0, plans: [2, 1] });
});
