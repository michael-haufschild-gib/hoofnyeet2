import assert from 'node:assert/strict';
import test from 'node:test';
import { specialCharge, specialReady } from '../../src/sim/combat/charge';
import { applyFury } from '../../src/sim/def';
import { createFury } from '../../src/sim/sim';
import { STEP, STRIKE } from '../../src/sim/tuning';
import type { FuryEvent, FuryState } from '../../src/sim/types/types';
import {
  perfectBot,
  playFury,
  recordFury,
  stepOnce,
} from '../support/fury-bot';
import { playButtons } from '../combat/entrants';

const first = { seed: 11, tutorial: true };

function arrive(s: FuryState) {
  while (s.phase === 'intro') stepOnce(s);
  assert.equal(s.phase, 'wave');
  return [...s.chart].sort((a, b) => a.at - b.at);
}

void test('a fresh Farm offers one patient sheep to each hoof and accepts either button first or both together', () => {
  for (const hand of ['L', 'R', 'both'] as const) {
    const s = createFury(first);
    const [a, b] = arrive(s);
    assert.deepEqual(
      [a?.actor, a?.side, a?.wait, b?.actor, b?.side, b?.wait],
      ['sheep', -1, true, 'sheep', 1, true],
    );
    assert.equal(a?.at, b?.at);
    assert.ok(a?.actor === 'sheep');
    while (s.time < a.at + 0.5) stepOnce(s);
    assert.deepEqual(
      s.enemies.filter((e) => e.actor === 'sheep').map((e) => e.d),
      [STRIKE, STRIKE],
    );
    if (hand !== 'R') applyFury(s, 'L');
    if (hand !== 'L') applyFury(s, 'R');
    stepOnce(s);
    assert.equal(s.tally.hits, hand === 'both' ? 2 : 1);
    if (hand !== 'both') applyFury(s, hand === 'R' ? 'L' : 'R');
    stepOnce(s);
    assert.equal(s.tally.hits, 2);
  }
});

void test('five direct kicks charge Assquake before two staggered files reach the first rider', () => {
  const s = createFury(first);
  const chart = arrive(s);
  const events = playFury(s, (now) => now.tally.hits === 5, 12);
  assert.equal(specialReady(s), true);
  assert.equal(specialCharge(s), 5);
  assert.equal(s.tally.hits, 5);
  assert.deepEqual(
    events.filter((e) => e.type === 'kill').map((e) => e.cause),
    Array(5).fill('kick'),
  );
  const front = chart.slice(5, 7);
  assert.deepEqual(
    front.map((e) => e.side),
    [1, -1],
  );
  assert.ok(
    Math.abs((front[1]?.at ?? 0) - (front[0]?.at ?? 0) - s.grid.beat) < STEP,
  );
  assert.deepEqual(
    chart.slice(5).map((e) => e.kind),
    Array(6).fill('grunt'),
  );
});

void test('kicks alone finish the Farm through the runner and Combine then offer all three demonstrable perks', () => {
  const { state, end } = recordFury(
    first,
    perfectBot,
    (s) => s.phase === 'pick',
  );
  assert.equal(state.phase, 'pick');
  assert.ok(end * STEP > 23 && end * STEP < 36, end * STEP + 's');
  assert.deepEqual(state.offer, ['pinball', 'rubber', 'frog']);
  assert.deepEqual(state.perks, []);
  const s = createFury(first);
  const events = playFury(s, (now) => now.phase === 'clear');
  const runner = events.findIndex(
    (e) => e.type === 'kill' && e.kind === 'runner',
  );
  const egg = events.findIndex(
    (e) => e.type === 'kill' && e.actor === 'panicEgg',
  );
  assert.ok(runner > 0 && egg > runner);
});

function trial(stop: number, perks: FuryState['perks']) {
  const seed = 111;
  const resume = { ...createFury({ seed }).checkpoint, stop, perks };
  const s = createFury({ seed, resume });
  const notes = arrive(s);
  const events = playFury(s, (now) => now.phase === 'lull', 18);
  assert.equal(s.phase, 'lull');
  return { notes, events };
}

function contacts(events: FuryEvent[]) {
  return events.filter((e) => e.type === 'bowled');
}

void test('Candy gives each opening perk real targets before showing a doughnut alone and then behind a marcher', () => {
  const shoes = trial(1, ['pinball']);
  const bounce = trial(1, ['rubber']);
  const rain = trial(1, ['frog']);
  const firstVictim = shoes.events.find((e) => e.type === 'kill');
  assert.ok(firstVictim?.actor === 'frosty');
  assert.ok(
    contacts(shoes.events).filter((e) => e.source === firstVictim.uid).length >=
      4,
  );
  const body = bounce.events.find((e) => e.type === 'kill');
  assert.ok(body?.actor === 'frosty');
  assert.deepEqual(
    [
      ...new Set(
        contacts(bounce.events)
          .filter((e) => e.source === body.uid)
          .map((e) => e.side),
      ),
    ].sort((a, b) => a - b),
    [-1, 1],
  );
  const drop = rain.events.findIndex(
    (e) => e.type === 'gadget' && e.id === 'frog',
  );
  const clank = rain.events.findIndex(
    (e) => e.type === 'kill' && e.kind === 'tank',
  );
  assert.ok(drop >= 0 && drop < clank);
  for (const pack of [shoes, bounce, rain]) {
    assert.deepEqual(
      pack.notes.slice(-3).map((n) => n.kind),
      ['tank', 'grunt', 'tank'],
    );
    assert.deepEqual(
      pack.notes.filter((n) => n.kind === 'tank').map((n) => n.actor),
      ['donut', 'donut'],
    );
    assert.equal(pack.notes.at(-1)?.side, pack.notes.at(-2)?.side);
  }
});

void test('Carnival puts a rabbit in the open for a return and its partner behind a drive target', () => {
  const { events, notes } = trial(2, []);
  assert.equal(notes[0]?.actor, 'magicRabbit');
  assert.deepEqual(
    events
      .filter((e) => e.type === 'kill')
      .filter((e) => e.actor === 'magicRabbit')
      .map((e) => e.cause),
    ['return', 'drive'],
  );
});

void test('a full Farm bank waits through the lull and buys Meat Copter in the next world', () => {
  const s = createFury(first);
  playFury(s, (now) => now.tally.hits === 10, 22);
  assert.equal(s.phase, 'lull');
  assert.equal(specialReady(s), false);
  playButtons(s, 'S');
  assert.equal(specialCharge(s), 5);
  assert.equal(s.tally.lastSpecial, undefined);
  playFury(s, (now) => now.stop === 1, 60);
  const carry = s.tally.hits;
  assert.equal(carry, 21);
  playFury(s, (now) => now.tally.hits === carry + 7, 60);
  assert.equal(s.stop, 1);
  assert.equal(s.tally.hits, 28);
  assert.equal(specialReady(s), true);
  const events = playButtons(s, 'S');
  for (let i = 0; i < 170; i++) events.push(...stepOnce(s));
  assert.deepEqual(s.tally.lastSpecial, { atHit: 28, uses: 1 });
  assert.deepEqual(
    events.filter((e) => e.type === 'kill').map((e) => [e.actor, e.cause]),
    [
      ['butter', 'special'],
      ['sourTrio', 'drive'],
    ],
  );
  assert.equal(s.tally.hurts, 0);
});

void test('the Carnival crew waits for the first tomato return and starts up again behind the clown', () => {
  const s = createFury({
    seed: 11,
    resume: {
      ...createFury({ seed: 11 }).checkpoint,
      stop: 2,
      perks: ['frog'],
    },
  });
  const frog = s.gadgets[0];
  assert.ok(frog?.id === 'frog');
  frog.next = 0;
  const chart = arrive(s);
  const clown = chart.find((n) => n.actor === 'pieClown');
  assert.ok(clown?.kind === 'grunt');
  assert.equal(s.crewAt, clown.at);
  const events = playFury(s, (now) => now.phase === 'lull', 18);
  const tomato = events.findIndex(
    (e) =>
      e.type === 'kill' && e.actor === 'magicRabbit' && e.cause === 'return',
  );
  const assist = events.findIndex(
    (e) => e.type === 'gadget' && e.id === 'frog',
  );
  assert.ok(tomato >= 0 && assist > tomato);
  assert.equal(
    events.filter(
      (e) =>
        e.type === 'kill' && e.actor === 'magicRabbit' && e.cause === 'drive',
    ).length,
    1,
  );
});
