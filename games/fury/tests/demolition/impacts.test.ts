import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEMOLITION_DISPLAY,
  DEMOLITION_GO,
  DEMOLITION_LIMIT,
  demolitionResult,
} from '../../src/sim/demolition';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import { playButtons } from '../combat/entrants';
import { stepOnce } from '../support/fury-bot';

function crossing(level = 15) {
  const s = createFury({ seed: 11 });
  s.stop = level - 1;
  s.phase = 'travel';
  s.since = STEP - 1.8;
  s.tally.hits = 40;
  s.tally.lastSpecial = { atHit: 30, uses: 3 };
  s.tally.score = 900;
  s.tally.coins = 300;
  s.tally.combo = 6;
  s.tally.bosses = level;
  s.meter.rage = 1;
  s.meter.meter = 1;
  s.meter.armed = true;
  stepOnce(s);
  return s;
}

function beforeGo(level = 15) {
  const s = crossing(level);
  for (let t = 1; t < DEMOLITION_GO; t++) stepOnce(s);
  return s;
}

void test('mashing through the last countdown tick queues no attack and only a new press dents the car on GO', () => {
  const s = crossing();
  assert.equal(DEMOLITION_GO, 426);
  assert.equal(DEMOLITION_DISPLAY, 540);
  for (let t = 1; t < 426; t++) {
    assert.deepEqual(playButtons(s, 'L', 'L', 'R', 'P', 'sDown', 'sUp'), []);
  }
  assert.equal(s.step - s.levelStep, 425);
  assert.equal(s.demolition?.ticks, 0);
  assert.equal(s.demolition?.damage, 0);
  assert.deepEqual(s.inbox, []);
  assert.deepEqual(s.pony.queued, { '-1': null, 1: null });
  const idle = structuredClone(s);
  assert.deepEqual(stepOnce(idle), []);
  assert.equal(idle.demolition?.ticks, 1);
  assert.equal(idle.demolition?.damage, 0);
  const hits = playButtons(s, 'L');
  assert.equal(s.step - s.levelStep, 426);
  assert.equal(s.demolition?.ticks, 1);
  assert.deepEqual(
    hits.flatMap((e) => (e.type === 'kick' ? [e.demolition] : [])),
    [{ damage: 2, reaction: 'dent' }],
  );
});

void test('the first left and right kicks dent one Trabant in logged order without spending any combat rewards', () => {
  const s = beforeGo();
  const protectedState = () =>
    structuredClone({
      tally: s.tally,
      hearts: s.pony.hearts,
      meter: s.meter,
      tape: s.tape,
      perks: s.perks,
      gadgets: s.gadgets,
      checkpoint: s.checkpoint,
      feats: s.feats,
      news: s.news,
    });
  const before = protectedState();
  const events = playButtons(s, 'S', 'R', 'L', 'S', 'X', { pick: 0 });
  assert.deepEqual(
    events.flatMap((e) =>
      e.type === 'kick' ? [[e.side, e.grade, e.demolition]] : [],
    ),
    [
      [1, 'good', { damage: 1, reaction: 'dent' }],
      [-1, 'perfect', { damage: 3, reaction: 'dent' }],
    ],
  );
  assert.equal(events.length, 2);
  assert.deepEqual(s.demolition, {
    target: 'trabant',
    lap: 0,
    ticks: 1,
    damage: 3,
  });
  assert.equal(s.pony.aim, -1);
  assert.deepEqual(protectedState(), before);
  assert.deepEqual(playButtons(s, 'S'), []);
  assert.equal(s.demolition?.ticks, 2);
  assert.deepEqual(protectedState(), before);
});

// Negative runs are HOOF, positive runs YEET. Predictions independent of exposedSide.
const ROUTES = [
  [-18, 18, -18, 18],
  [15, -19, 9, -19, 14],
  [-10, 20, -15, 15, -10, 10],
  [16, -16, 5, -21, 16, -5, 5],
  [-11, 11, -11, 11, -11, 11, -11, 11],
  [-6, 11, -5, 6, -11, 11, -11, 16, -11],
  [6, -5, 6, -16, 17, -5, 6, -5, 11, -11],
  [-6, 5, -11, 11, -6, 11, -5, 11, -6, 5, -11],
];

function letters(runs: number[]) {
  return runs.map((n) => (n < 0 ? 'L' : 'R').repeat(Math.abs(n))).join('');
}

function route(level: number, pattern: string) {
  const s = beforeGo(level);
  const strikes = [];
  for (let i = 0; i < 176; i++) {
    if (i > 0) for (let t = 1; t < 15; t++) stepOnce(s);
    const action = pattern[i % pattern.length] === 'L' ? 'L' : 'R';
    const kick = playButtons(s, action).find((e) => e.type === 'kick');
    if (!kick?.demolition) throw new Error('no impact at kick ' + i);
    strikes.push(kick);
    if (kick.demolition.reaction === 'finish') break;
  }
  return { s, strikes };
}

void test('each new weak point route takes one more change of side and beats equal-rate blind play at eight presses per second', () => {
  for (const [index, runs] of ROUTES.entries()) {
    const level = 15 * (index + 1);
    const pattern = letters(runs);
    const seam = Math.min(44, 36 + index * 2);
    const taps = seam * 2;
    const { s, strikes } = route(level, pattern);
    assert.equal(strikes.length, taps, pattern);
    assert.equal(strikes.filter((e) => e.grade === 'perfect').length, taps);
    assert.equal(
      strikes.filter((e, i) => i > 0 && e.side !== strikes[i - 1]?.side).length,
      index + 3,
    );
    assert.deepEqual(
      strikes.flatMap((e) =>
        e.demolition?.reaction === 'dent' ? [] : [e.demolition],
      ),
      [
        { damage: seam, reaction: 'break' },
        { damage: 2 * seam, reaction: 'break' },
        { damage: 3 * seam, reaction: 'break' },
        { damage: 4 * seam, reaction: 'finish' },
      ],
    );
    assert.equal(s.demolition?.ticks, (taps - 1) * 15 + 1);
    for (const mash of ['LR', 'RL', 'L', 'R']) {
      const blind = route(level, mash);
      assert.equal(blind.s.demolition?.damage, 4 * seam);
      assert.ok(blind.strikes.length >= taps + 12, pattern + ' vs ' + mash);
      assert.ok((blind.s.demolition?.ticks ?? 0) >= (taps + 11) * 15 + 1);
    }
  }
});

void test('a simultaneous last hit stops the time once and displays the same result until the next intro', () => {
  const s = beforeGo();
  const round = s.demolition;
  if (!round) throw new Error('no bonus');
  round.damage = 142;
  round.ticks = 300;
  s.step += 300;
  s.time = s.step * STEP;
  const damage = playButtons(s, 'R', 'L', 'R', 'S');
  assert.deepEqual(
    damage.flatMap((e) => (e.type === 'kick' ? [e.demolition] : [])),
    [{ damage: 144, reaction: 'finish' }],
  );
  for (let t = 1; t < DEMOLITION_DISPLAY; t++)
    assert.deepEqual(playButtons(s, 'S', 'L', 'R'), []);
  assert.equal(s.demolition?.ticks, 301);
  assert.equal(s.phase, 'demolition');
  const next = playButtons(s, 'L', 'R');
  assert.deepEqual(
    next.map((e) => e.type),
    ['music', 'phase'],
  );
  assert.equal(s.phase, 'intro');
  assert.equal(s.demolition, undefined);
  assert.equal(s.levelStep, s.step);
  assert.equal(s.stop, 15);
  assert.equal(s.tally.hits, 40);
  assert.equal(s.tally.whiffs, 0);
  assert.deepEqual(s.inbox, []);
  assert.deepEqual(stepOnce(s), []);
});

void test('an idle bonus ends without a fabricated hit or death while a real contact on the final tick still wins', () => {
  const s = beforeGo();
  for (let t = 0; t < 5399; t++) stepOnce(s);
  assert.equal(s.demolition?.ticks, 5399);
  const last = structuredClone(s);
  if (!last.demolition) throw new Error('no bonus');
  last.demolition.damage = 142;
  assert.deepEqual(
    playButtons(last, 'R').flatMap((e) =>
      e.type === 'kick' ? [e.demolition] : [],
    ),
    [{ damage: 144, reaction: 'finish' }],
  );
  assert.equal(last.demolition.ticks, 5400);
  assert.equal(demolitionResult(last.demolition), 'wrecked');
  assert.deepEqual(stepOnce(s), [{ type: 'demolition-timeout' }]);
  assert.deepEqual(playButtons(s, 'L'), []);
  assert.equal(s.demolition?.ticks, 5400);
  assert.equal(s.demolition?.damage, 0);
  assert.equal(demolitionResult(s.demolition), 'timeout');
  for (let t = 1; t < DEMOLITION_DISPLAY; t++) stepOnce(s);
  assert.equal(s.phase, 'intro');
  assert.equal(s.tally.deaths, 0);
  assert.equal(s.tally.hits, 40);
  assert.equal(s.stop, 15);
});

void test('a rebased mash can book only one waiting hoof per side and never carry an unused blow into combat', () => {
  const s = beforeGo();
  const burst = playButtons(s, 'R', 'R', 'R', 'S', 'L', 'L', 'L');
  assert.deepEqual(
    burst.flatMap((e) => (e.type === 'kick' ? [e.side] : [])),
    [1, -1],
  );
  for (let t = 1; t < 9; t++) assert.deepEqual(stepOnce(s), []);
  assert.deepEqual(
    stepOnce(s).flatMap((e) => (e.type === 'kick' ? [e.side] : [])),
    [-1, 1],
  );
  assert.equal(s.demolition?.damage, 6);
  const round = s.demolition;
  if (!round) throw new Error('no bonus');
  round.damage = 143;
  assert.deepEqual(playButtons(s, 'R', 'L'), []);
  for (let t = 2; t < 9; t++) assert.deepEqual(stepOnce(s), []);
  assert.deepEqual(
    stepOnce(s).flatMap((e) => (e.type === 'kick' ? [e.side] : [])),
    [-1],
  );
  assert.deepEqual(s.pony.queued, { '-1': null, 1: null });
  for (let t = 0; t < DEMOLITION_DISPLAY; t++) stepOnce(s);
  assert.equal(s.phase, 'intro');
  assert.deepEqual(stepOnce(s), []);
  assert.equal(s.tally.whiffs, 0);
});

void test('a long bonus leaves exactly the same active Rampage and machine delays for the upcoming fight', () => {
  const s = crossing();
  s.meter.until = s.time + 3.5;
  s.meter.rage = 0;
  const crew = s.gadgets.map((g) => Math.round((g.next - s.time) / STEP));
  s.pony.beansAt = s.time + 1;
  const span = DEMOLITION_GO - 1 + DEMOLITION_LIMIT + DEMOLITION_DISPLAY;
  for (let t = 0; t < span; t++) stepOnce(s);
  assert.equal(s.phase, 'intro');
  assert.equal(Math.round((s.meter.until - s.time) / STEP), 420);
  assert.deepEqual(
    s.gadgets.map((g) => Math.round((g.next - s.time) / STEP)),
    crew,
  );
  assert.equal(Math.round((s.pony.beansAt - s.time) / STEP), 120);
  assert.equal(s.tally.hits, 40);
  assert.equal(s.tally.combo, 6);
});

void test('a rematch with the Trabant at level 135 flips the first exposed part and keeps the grown-up shell', () => {
  const s = beforeGo(135);
  assert.deepEqual(s.demolition, {
    target: 'trabant',
    lap: 1,
    ticks: 0,
    damage: 0,
  });
  assert.deepEqual(
    playButtons(s, 'R').flatMap((e) => (e.type === 'kick' ? [e.grade] : [])),
    ['perfect'],
  );
  const repeat = route(135, letters([22, -22, 22, -22]));
  assert.equal(repeat.strikes.length, 88);
  assert.equal(repeat.s.demolition?.damage, 176);
});

void test('travel enters directly into the next fight on both sides of every milestone and does not start a bonus at zero', () => {
  for (let stop = 1; stop <= 240; stop++) {
    const s = crossing(stop);
    assert.equal(s.phase, stop % 15 === 0 ? 'demolition' : 'intro');
  }
  const start = createFury({ seed: 11 });
  assert.equal(start.phase, 'intro');
  assert.equal(start.demolition, undefined);
});

void test('an overlapping pair strikes once per hoof and inert POWER or SPECIAL presses never start a command', () => {
  const s = beforeGo();
  const before = structuredClone(s.meter);
  const hits = playButtons(
    s,
    'P',
    'sDown',
    { key: 'P', held: 'S' },
    'sUp',
    'L',
    { key: 'R', held: 'L' },
    'cancel',
  );
  assert.deepEqual(
    hits.flatMap((e) => (e.type === 'kick' ? [e.side] : [])),
    [-1, 1],
  );
  assert.equal(s.demolition?.damage, 3);
  for (let i = 0; i < 15; i++) playButtons(s, 'P', 'S');
  const repeat = playButtons(s, 'P', { key: 'R', held: 'P' }, 'sDown', {
    key: 'S',
    held: 'P',
  });
  assert.deepEqual(
    repeat.flatMap((e) => (e.type === 'kick' ? [e.side] : [])),
    [1],
  );
  assert.equal(s.demolition?.damage, 4);
  assert.deepEqual(s.meter, before);
  assert.equal(s.footwork, undefined);
});

void test('level sixteen releases the fridge on its actual opening tick after a clean scrap or timeout', () => {
  for (const route of [letters([-18, 18, -18, 18]), '']) {
    const s = createFury({ seed: 11, perks: ['fridge'] });
    s.stop = 14;
    s.step = 106188;
    s.time = s.step * STEP;
    s.phase = 'travel';
    s.since = s.time - 1.8;
    stepOnce(s);
    assert.equal(s.demolition?.target, 'trabant');
    const delay =
      DEMOLITION_GO -
      1 +
      (route ? 1066 : DEMOLITION_LIMIT) +
      DEMOLITION_DISPLAY;
    for (let t = 0; t < delay; t++) {
      const key = route[(t + 1 - DEMOLITION_GO) / 15];
      if (key === 'R' || key === 'L') playButtons(s, key);
      else stepOnce(s);
    }
    assert.equal(s.phase, 'intro');
    assert.equal(s.levelStep, 106189 + delay);
    const fridge = s.gadgets.find((g) => g.id === 'fridge');
    assert.equal(fridge?.next, (s.levelStep + 636) * STEP);
  }
});
