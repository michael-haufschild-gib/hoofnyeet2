import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultFurySave } from '../../src/save/save';
import { createFury } from '../../src/sim/sim';
import { optionsFor, planRun } from '../../src/ui/selection';
import { STEP } from '../../src/sim/tuning';
import { marchingSheep, playButtons } from '../combat/entrants';
import { stageWave } from '../combat/venue-run';

function clang(level: number, speed: number, riders = 0, tries = 0, shift = 0) {
  const s = stageWave(level);
  s.checkpoint.tries = tries;
  s.step = shift;
  s.time = shift * STEP;
  const tin = marchingSheep(s, s.time + 0.18, 1);
  tin.v = speed;
  tin.hard = true;
  if (riders) tin.riders = riders;
  assert.equal(
    playButtons(s, 'R').find((e) => e.type === 'kick')?.grade,
    'whiff',
  );
  while (s.step < shift + 29) playButtons(s);
  const hit = playButtons(s, 'R');
  assert.equal(hit.find((e) => e.type === 'clang')?.uid, tin.uid);
  return { s, tin };
}

type Contest = 'turn' | 'crowd' | 'focused' | 'miss';

function openBrim(contest: Contest, open: number, shift: number) {
  const { s, tin } = clang(40, 741.6, 3, 0, shift);
  if (contest === 'turn') marchingSheep(s, (shift + 44) * STEP, -1);
  if (contest === 'crowd' || contest === 'focused')
    marchingSheep(s, (shift + 64) * STEP, 1).v = 500;
  if (contest !== 'focused') {
    while (s.step < shift + 43) playButtons(s);
    const away = playButtons(s, 'L');
    assert.equal(
      away.find((e) => e.type === 'kick')?.grade,
      contest === 'turn' ? 'perfect' : 'whiff',
    );
  }
  while (s.step < shift + open - 1) playButtons(s);
  const ring = playButtons(s, 'R');
  assert.equal(ring.find((e) => e.type === 'clang')?.uid, tin.uid);
  return { s, tin };
}

function brimReply(contest: Contest, open: number, reply: number, shift = 0) {
  const { s, tin } = openBrim(contest, open, shift);
  while (s.step < shift + reply) {
    const events =
      s.step + 1 === shift + reply ? playButtons(s, 'R') : playButtons(s);
    const result = events.find(
      (e) => (e.type === 'hurt' || e.type === 'hit') && e.uid === tin.uid,
    );
    if (result) return [result.type, s.step - shift];
  }
  return [];
}

void test('a contested turn back to the same helmet keeps the fixed third kick through an earlier opening', () => {
  for (const shift of [0, 305627]) {
    for (const contest of ['turn', 'crowd'] as const) {
      for (const open of [60, 64]) {
        assert.deepEqual(brimReply(contest, open, 84, shift), ['hit', 84]);
      }
      assert.deepEqual(brimReply(contest, 60, 85, shift), ['hit', 85]);
      assert.deepEqual(brimReply(contest, 60, 86, shift), ['hurt', 85]);
    }
  }
});

void test('the old contact stands for a focused hoof or an empty turn with no second attacker', () => {
  for (const contest of ['focused', 'miss'] as const) {
    assert.deepEqual(brimReply(contest, 60, 84), ['hurt', 82]);
    assert.deepEqual(brimReply(contest, 64, 84), ['hit', 84]);
  }
});

void test('fast helmets give less ground before and during overtime and Again restores the full shove', () => {
  for (const [level, speed, riders, tries, ticks] of [
    [25, 600, 0, 0, 32],
    [26, 600, 0, 0, 30],
    [27, 600, 0, 0, 28],
    [28, 600, 0, 0, 25],
    [30, 350, 0, 0, 32],
    [30, 350, 5, 0, 28],
    [35, 600, 5, 0, 25],
    [36, 600, 5, 1, 41],
    [37, 600, 5, 0, 41],
    [43, 1400, 6, 0, 41],
    [50, 1400, 6, 0, 36],
    [60, 1400, 6, 0, 30],
    [67, 1400, 6, 0, 25],
    [100, 950, 0, 0, 33],
    [100, 1100, 0, 0, 31],
    [100, 1100, 6, 0, 26],
    [100, 1400, 6, 0, 25],
    [100, 1400, 6, 1, 41],
    [100, 1400, 6, 2, 41],
  ] as const) {
    const { s, tin } = clang(level, speed, riders, tries);
    const last = s.step + ticks;
    while (s.step < last - 1) playButtons(s);
    assert.equal(s.tally.hurts, 0);
    assert.equal(playButtons(s).find((e) => e.type === 'hurt')?.uid, tin.uid);
    assert.equal(s.tally.hurts, 1);
  }
});

void test('overdue level 30 and level 100 stacks take every reply through the last tick of their shove', () => {
  for (const level of [30, 100]) {
    for (let tap = 1; tap <= 25; tap++) {
      const { s, tin } = clang(level, 1400, 6, 0, 7001);
      const start = s.step;
      const at = start + Math.max(9, tap);
      while (s.step < at - 1) {
        if (s.step + 1 === start + tap) playButtons(s, 'R');
        else playButtons(s);
      }
      const out = tap < 9 ? playButtons(s) : playButtons(s, 'R');
      const reply = out.find((e) => e.type === 'hit' || e.type === 'clang');
      assert.equal(reply?.type, level === 30 ? 'hit' : 'clang');
      assert.equal(reply?.uid, tin.uid);
      if (level === 100) {
        playButtons(s, 'R');
        while (s.step < at + 8) playButtons(s);
        const last = playButtons(s);
        assert.equal(last.find((e) => e.type === 'hit')?.uid, tin.uid);
      }
      assert.equal(s.pony.queued[1], null);
      assert.equal(s.tally.hurts, 0);
    }
  }
});

void test('a second helmet cannot steal the first reply while the same hoof recovers', () => {
  const s = stageWave(70);
  const first = marchingSheep(s, 30 * STEP, 1);
  const second = marchingSheep(s, 58 * STEP, 1);
  first.hard = second.hard = true;
  playButtons(s, 'R');
  while (s.step < 59) playButtons(s);
  assert.equal(
    playButtons(s, 'R').find((e) => e.type === 'clang')?.uid,
    first.uid,
  );
  while (s.step < 89) playButtons(s);
  assert.equal(
    playButtons(s, 'R').find((e) => e.type === 'clang')?.uid,
    second.uid,
  );
  playButtons(s, 'R');
  assert.equal(s.tally.hurts, 0);
  while (s.step < 98) playButtons(s);
  const reply = playButtons(s);
  assert.equal(reply.find((e) => e.type === 'clang')?.uid, second.uid);
  assert.equal(s.pony.queued[1], null);
  playButtons(s, 'R');
  while (s.step < 107) playButtons(s);
  const last = playButtons(s);
  assert.equal(last.find((e) => e.type === 'hit')?.uid, second.uid);
  assert.equal(last.find((e) => e.type === 'bowled')?.uid, first.uid);
  assert.equal(s.pony.queued[1], null);
  assert.equal(s.tally.hurts, 0);
});

void test('a glance pushes only the follower due before this hoof unlocks and the queued tap still lands', () => {
  const s = stageWave(79);
  const first = marchingSheep(s, 58 * STEP, 1);
  const due = marchingSheep(s, 59 * STEP, 1);
  const next = marchingSheep(s, 67 * STEP, 1);
  first.hard = true;
  playButtons(s, 'R');
  while (s.step < 89) playButtons(s);
  const at = next.at;
  const out = playButtons(s, 'R');
  assert.equal(out.find((e) => e.type === 'clang')?.uid, first.uid);
  assert.equal(due.at, s.pony.locks[1]);
  assert.equal(next.at, at);
  playButtons(s, 'R');
  while (s.step < 98) playButtons(s);
  const reply = playButtons(s);
  assert.equal(reply.find((e) => e.type === 'hit')?.uid, next.uid);
  assert.equal(s.tally.hurts, 0);
});

void test('two equal arrivals keep their booking order when the kick makes room for another tap', () => {
  for (const lead of [0, STEP / 1000]) {
    const s = stageWave(62);
    s.step = 305627;
    s.time = s.step * STEP;
    marchingSheep(s, s.time + 0.14, 1);
    const first = marchingSheep(s, (s.step + 23) * STEP, 1);
    const other = marchingSheep(s, s.time + 23 * STEP - lead, 1);
    playButtons(s, 'R');
    assert.equal(s.tally.hits, 1);
    assert.equal((lead ? other : first).at, s.time + 0.2);
    assert.equal((lead ? first : other).at, s.time + 0.2 + 0.05);
  }
});

void test('a hoof keeps its first target when two strike times differ only by clock rounding', () => {
  for (const lead of [0, STEP / 1000]) {
    const s = stageWave(140);
    s.step = 140;
    s.time = s.step * STEP;
    const first = marchingSheep(s, (s.step - 5) * STEP, 1);
    const other = marchingSheep(s, (s.step - 1) * STEP - 4 * STEP - lead, 1);
    const hit = playButtons(s, 'R').find((e) => e.type === 'hit');
    assert.equal(hit?.uid, lead ? other.uid : first.uid);
  }
});

function opening(level: number, at: number, gap: number) {
  const save = defaultFurySave();
  const s = createFury(
    optionsFor(planRun({ freeLevel: level }, save, 11), save),
  );
  const marks: [string, number][] = [];
  const third = at + 20 + gap;
  for (let tick = 1; tick <= third; tick++) {
    const right = [at - 22, at, at + 20, third].includes(tick);
    const pad = right ? 'R' : tick === at - 32 ? 'L' : undefined;
    const out = pad ? playButtons(s, pad) : playButtons(s);
    for (const e of out) {
      if (e.type !== 'clang' && e.type !== 'hit' && e.type !== 'hurt') continue;
      if (e.uid === 1) marks.push([e.type, tick]);
    }
  }
  return marks;
}

void test('two paid clangs on the first riders at 98 and 200 leave a full third hoof through tick 25', () => {
  for (const [level, at] of [
    [98, 135],
    [200, 142],
  ] as const) {
    const start = [
      ['clang', at],
      ['clang', at + 20],
    ];
    for (const gap of [18, 20, 22, 24, 25])
      assert.deepEqual(opening(level, at, gap), [
        ...start,
        ['hit', at + 20 + gap],
      ]);
    assert.deepEqual(opening(level, at, 26), [...start, ['hurt', at + 45]]);
  }
});

void test('the paired hooves open both level 129 helmets through a four-tick stagger and hit both before damage', () => {
  const save = defaultFurySave();
  const s = createFury(optionsFor(planRun({ freeLevel: 129 }, save, 11), save));
  const paid: number[] = [];
  for (let tick = 1; tick <= 199; tick++) {
    const left = [133, 155, 175, 195].includes(tick);
    const right = [123, 159, 179, 199].includes(tick);
    const out = left
      ? playButtons(s, 'L')
      : right
        ? playButtons(s, 'R')
        : playButtons(s);
    for (const e of out) {
      if (e.type === 'hit' && e.uid <= 2) paid.push(e.uid);
    }
  }
  assert.deepEqual(paid, [1, 2]);
  assert.equal(s.tally.hurts, 0);
});

function lateContact(mercy: number, turn = 0) {
  const { s, tin } = clang(101, 1400, 6);
  s.pony.invuln = mercy * STEP;
  while (s.step < 75) {
    const next = s.step + 1;
    const pad = next === 50 ? 'R' : next === turn ? 'L' : undefined;
    const out = pad ? playButtons(s, pad) : playButtons(s);
    for (const e of out) {
      if ((e.type === 'bonk' || e.type === 'hurt') && e.uid === tin.uid)
        return [e.type, next];
    }
  }
  return [];
}

void test('a late opening preserves the covered rebound and a turn keeps the usual contact', () => {
  assert.deepEqual(lateContact(55), ['hurt', 75]);
  assert.deepEqual(lateContact(56), ['bonk', 55]);
  assert.deepEqual(lateContact(67), ['bonk', 55]);
  assert.deepEqual(lateContact(68), ['bonk', 67]);
  assert.deepEqual(lateContact(0, 40), ['hurt', 67]);
  assert.deepEqual(lateContact(0, 60), ['hurt', 67]);
});

void test('an opened heavy helmet on the heel cannot erase an unopposed opposite bite in either order', () => {
  for (const reverse of [true, false]) {
    const { s } = clang(101, 1400, 6);
    const other = marchingSheep(s, 35 * STEP, -1);
    if (reverse) s.enemies.reverse();
    while (s.step < 66) {
      if (s.step === 49) playButtons(s, 'R');
      else playButtons(s);
    }
    const out = playButtons(s);
    assert.equal(out.find((e) => e.type === 'hurt')?.uid, other.uid);
    assert.equal(s.pony.hearts, 2);
  }
});

void test('a scuffed opposite hoof cannot extend the opening in either paired input order', () => {
  for (const pair of [
    ['L', 'R'],
    ['R', 'L'],
  ] as const) {
    const { s, tin } = clang(101, 1400, 6);
    while (s.step < 49) playButtons(s);
    const out = playButtons(s, ...pair);
    assert.equal(out.find((e) => e.type === 'clang')?.uid, tin.uid);
    assert.equal(
      out.some(
        (e) => e.type === 'kick' && e.side === -1 && e.grade === 'whiff',
      ),
      true,
    );
    while (s.step < 66) playButtons(s);
    assert.equal(playButtons(s).find((e) => e.type === 'hurt')?.uid, tin.uid);
  }
});

void test('earned cover through the first arrival bounces the opening on its last protected tick', () => {
  const { s, tin } = clang(101, 1400, 6);
  s.meter.guard = { atHit: s.tally.hits, untilTick: 54 };
  s.meter.protectedUntil = 56;
  while (s.step < 49) playButtons(s);
  assert.equal(
    playButtons(s, 'R').find((e) => e.type === 'clang')?.uid,
    tin.uid,
  );
  while (s.step < 54) playButtons(s);
  const rebound = playButtons(s).find((e) => e.type === 'bonk');
  assert.equal(rebound?.uid, tin.uid);
  assert.equal(rebound?.guarded, undefined);
  assert.equal(s.tally.hurts, 0);
});
