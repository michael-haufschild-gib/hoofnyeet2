import assert from 'node:assert/strict';
import test from 'node:test';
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
