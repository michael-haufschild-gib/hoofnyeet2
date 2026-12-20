import assert from 'node:assert/strict';
import test from 'node:test';
import { runMobileCareer } from '../../../games/fury/scripts/players/career.mjs';
import { createMobilePilot } from '../../../games/fury/scripts/players/mobile.mjs';
import { mobilePerson } from '../../../games/fury/scripts/players/people.mjs';
import { MobileThumbs } from '../../../games/fury/scripts/players/thumbs.mjs';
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

void test('familiar tempo options preserve a runner’s own cadence across songs while effort slows the hands', () => {
  const times = (tempo, bpm, load, roll = () => 0.5) => {
    const person = mobilePerson({ ...trained, tempo, rate: 7.5, fatigue: 0.2 });
    return mobilePhrase(0, 0, 60 / bpm, person, roll, load).notes.map(
      (n) => n.at,
    );
  };
  for (const tempo of ['live', 'title', 'ride'])
    for (const bpm of [108, 160, 172, 180, 219.648]) {
      assert.deepEqual(times(tempo, bpm, 0), [0, 16, 32, 48]);
      assert.deepEqual(times(tempo, bpm, 1), [0, 20, 40, 60]);
    }
  const draw = [0.5, 0.9, 0.1].flatMap((n) => [n, n, n]);
  assert.deepEqual(
    times('live', 180, 0, () => draw.shift() ?? 0.5),
    [0, 18, 32, 48],
  );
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
  return (level, count = 1, resting = [], recent = []) => {
    const s = lessonWave(level);
    s.tally.hits = 0;
    if (recent.length) s.tally.recent = recent.map((n) => FOOTWORK[n - 1].code);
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

void test('a rehearsed fifth score has seven consecutive boxes and the pair retains its own second down', () => {
  const score = (setlist) =>
    mobilePhrase(
      4,
      0,
      0.45,
      mobilePerson({ ...trained, rate: 7.5, setlist }),
      () => 0.5,
      0,
    ).notes;
  const plain = score(false);
  assert.deepEqual(score(true), plain);
  assert.deepEqual(
    plain.map((n) => n.at),
    [0, 16, 32, 48, 48, 64, 80, 96],
  );
  assert.deepEqual(
    plain.map((n) => n.pair),
    [false, false, false, true, false, false, false, false],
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
  assert.equal(score(5)[3].at, score(5)[4].at);
  const hands = new MobileThumbs(person, () => 0.5);
  hands.advance(0);
  assert.equal(hands.press('L', 'phrase'), true);
  for (let tick = 4; tick < 32; tick += 4) {
    hands.advance(tick);
    assert.equal(hands.press('P', 'phrase'), false);
  }
  hands.advance(32);
  assert.equal(hands.press('P', 'phrase'), true);
  assert.deepEqual(hands.actions, ['P']);
  hands.advance(48);
  hands.advance(76);
  assert.equal(hands.press('L', 'phrase'), true);
  assert.deepEqual(hands.actions, ['cancel', 'L']);
  assert.equal(person.setlist, true);
});

void test('the fifth score at 30 Hz honors the 200 ms thumb switch and lands the pair in the same frame', () => {
  const edges = [];
  const play = rehearsal({
    hz: 30,
    moveMs: 200,
    pinch: true,
    onEdge: (e) => edges.push(e),
  });
  const take = play(46, 2, [1, 2, 3, 4]);
  assert.deepEqual(take, { plans: [5, 6], fired: ['LLRR.RX'] });
  const taps = edges.filter((e) => e.down && e.context === 'phrase');
  assert.equal(taps[2].tick - taps[1].tick, 24);
  assert.ok(taps[3].tick - taps[2].tick >= 20);
  assert.equal(taps[4].tick, taps[3].tick);
  assert.equal(taps[5].tick - taps[3].tick, 24);
  assert.equal(taps[6].tick - taps[5].tick, 24);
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

void test('consulting Moves uses one practiced opener and keeps the rest of the setlist on the same two thumbs', () => {
  const read = rehearsal({ guide: true, pinch: true, sight: 'feel' });
  assert.deepEqual(read(41, 3).plans, [1, 3, 4]);
  assert.deepEqual(read(41, 3, [1, 2]).plans, [3, 4, 5]);
  assert.deepEqual(read(41, 3, [1, 2]).plans, [3, 4, 5]);
  const early = rehearsal({ guide: true, pinch: true, sight: 'feel' });
  assert.deepEqual(early(30, 1, [1, 2]).plans, [3]);
  assert.deepEqual(early(19).plans, []);
  const short = rehearsal({ guide: true, knows: 2 });
  assert.deepEqual(short(41, 1, [], [1, 2]).plans, [2]);
  assert.deepEqual(short(41, 1, [2]).plans, [1]);
});

void test('the mobile career charges Pause and Moves separately and from memory costs neither', () => {
  const resume = { ...lessonWave(41).checkpoint, stop: 40 };
  function check(settings) {
    const plans = [];
    const c = runMobileCareer({
      ...trained,
      sight: 'feel',
      pinch: true,
      resume,
      levels: 41,
      tries: 1,
      ...settings,
      onPlan: (p) => plans.push(p.index + 1),
    });
    return [plans[0], c.totals.lookups, c.clock.menuTaps, c.clock.menuDelay];
  }
  assert.deepEqual(check({ guide: true }), [1, 1, 5, 398]);
  assert.deepEqual(
    check({ guide: true, pinch: false, setlist: false }),
    [1, 1, 3, 398],
  );
  assert.deepEqual(check({ fromMemory: true }), [2, 0, 1, 0]);
  assert.deepEqual(check({}), [2, 0, 1, 0]);
});
