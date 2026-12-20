import assert from 'node:assert/strict';
import test from 'node:test';
import { tinGuard } from '../../src/sim/combat/carry';
import { deflects } from '../../src/sim/combat/blast';
import { specialCharge, specialReady } from '../../src/sim/combat/charge';
import { KICK_LOCK, STEP } from '../../src/sim/tuning';
import { SPECIAL_COST } from '../../src/sim/types/special';
import { marchingSheep, playButtons } from '../combat/entrants';
import { bossBout } from '../combat/late-cast';
import { stageWave } from '../combat/venue-run';

function missed(at = 0.32) {
  const s = stageWave(37);
  const tin = marchingSheep(s, at, 1);
  tin.hard = true;
  playButtons(s, 'R');
  while (s.step < 27) playButtons(s);
  return { s, tin };
}

void test('a real clang opens one overtime hat and the queued reply earns the twentieth kick after its ordinary lock', () => {
  const { s, tin } = missed(0.25);
  const next = marchingSheep(s, 0.52, 1);
  next.hard = true;
  s.tally.hits = SPECIAL_COST - 1;
  assert.equal(deflects(s, tin, 'drive'), true);
  assert.equal(tinGuard(s, tin), 'braced');
  const out = playButtons(s, 'R');
  assert.equal(out.find((e) => e.type === 'clang')?.uid, tin.uid);
  assert.equal(tinGuard(s, tin), 'open');
  assert.equal(tinGuard(s, next), 'braced');
  assert.equal(tin.at, s.time + KICK_LOCK);
  assert.equal(specialCharge(s), SPECIAL_COST - 1);
  const release = s.step + Math.ceil(KICK_LOCK / STEP);
  playButtons(s, 'R');
  assert.equal(s.pony.queued[1]?.bided, false);
  while (s.step < release - 1) playButtons(s);
  assert.equal(specialReady(s), false);
  const reply = playButtons(s);
  assert.equal(reply.find((e) => e.type === 'hit')?.uid, tin.uid);
  assert.equal(specialReady(s), true);
  assert.equal(s.pony.queued[1], null);
  assert.equal(s.tally.whiffs, 1);
});

void test('a tap held by Spare Eyes rings the hat once and a fresh reply sends it flying', () => {
  const { s, tin } = missed(0.52);
  s.mods.patience = 0.32;
  while (s.step < 37) playButtons(s);
  playButtons(s, 'R');
  assert.equal(s.pony.queued[1]?.bided, true);
  while (s.step < 43) playButtons(s);
  const clang = playButtons(s);
  assert.equal(clang.find((e) => e.type === 'clang')?.uid, tin.uid);
  assert.equal(s.tally.hits, 0);
  while (s.step < 52) playButtons(s);
  assert.equal(playButtons(s, 'R').find((e) => e.type === 'hit')?.uid, tin.uid);
  assert.equal(s.tally.hits, 1);
});

void test('a fresh miss after a clang braces the same helmet again and keeps the other hoof clean', () => {
  const { s, tin } = missed();
  playButtons(s, 'R');
  const other = marchingSheep(s, 0.45, -1);
  other.hard = true;
  assert.equal(tinGuard(s, other), 'open');
  tin.at = 0.65;
  while (s.step < 36) playButtons(s);
  assert.equal(
    playButtons(s, 'R').find((e) => e.type === 'kick')?.grade,
    'whiff',
  );
  assert.equal(tinGuard(s, tin), 'braced');
  assert.equal(tinGuard(s, other), 'open');
});

void test('overtime retries retain the shorter brace after one death and two deaths', () => {
  for (const [tries, age] of [
    [1, 36],
    [2, 30],
  ] as const) {
    const { s, tin } = missed();
    s.checkpoint.tries = tries;
    while (s.step < age) playButtons(s);
    assert.equal(tinGuard(s, tin), 'braced');
    playButtons(s);
    assert.equal(tinGuard(s, tin), 'open');
  }
});

void test('an overtime hat arriving after the miss still opens on tick 42 without a clang', () => {
  const s = stageWave(37);
  marchingSheep(s, 1, -1);
  playButtons(s, 'R');
  playButtons(s);
  const tin = marchingSheep(s, 0.45, 1);
  tin.hard = true;
  while (s.step < 42) playButtons(s);
  assert.equal(tinGuard(s, tin), 'braced');
  const out = playButtons(s, 'R');
  assert.equal(out.find((e) => e.type === 'hit')?.uid, tin.uid);
});

void test('a miss before the timed approach leaves a slow helmet open on the beat', () => {
  const { s, tin } = missed(1);
  while (s.step < 119) playButtons(s);
  assert.equal(
    playButtons(s, 'R').find((e) => e.type === 'kill')?.uid,
    tin.uid,
  );
});

function duet(level: number) {
  const { s, host } = bossBout(level - 1);
  function punch(tick: number, key: 'L' | 'R') {
    while (s.step < tick - 1) playButtons(s);
    return playButtons(s, key);
  }
  return { s, host, punch };
}

void test('a level forty lunge braces just for a miss seen during its charge and still accepts the buffered reply', () => {
  for (const miss of [392, 394]) {
    const { s, host, punch } = duet(40);
    punch(298, 'R');
    punch(335, 'L');
    punch(372, 'L');
    assert.equal(
      punch(miss, 'R').find((e) => e.type === 'kick')?.grade,
      'whiff',
    );
    const first = punch(447, 'R');
    if (miss === 392) {
      assert.equal(first.find((e) => e.type === 'hit')?.uid, host.uid);
      continue;
    }
    assert.equal(first.find((e) => e.type === 'clang')?.uid, host.uid);
    assert.equal(host.at, s.pony.locks[1]);
    punch(448, 'R');
    while (s.step < 455) playButtons(s);
    assert.equal(playButtons(s).find((e) => e.type === 'hit')?.uid, host.uid);
    assert.equal(s.tally.hurts, 0);
  }
});

void test('a clanged overdue egg stays on the ground while the returning hoof recovers', () => {
  const { s, host, punch } = duet(44);
  punch(271, 'L');
  const out = punch(302, 'L');
  const egg = s.enemies.find((e) => e.owner === host.uid);
  if (!egg) assert.fail('Missing the opening egg');
  assert.equal(out.find((e) => e.type === 'clang')?.uid, egg.uid);
  assert.equal(egg.at, s.time);
  const y = egg.y;
  while (s.step < 310) {
    playButtons(s);
    assert.equal(egg.y, y);
  }
  const reply = punch(311, 'L');
  assert.equal(reply.find((e) => e.type === 'hit')?.uid, egg.uid);
  assert.equal(s.tally.hurts, 0);
});

void test('a clanged helmet accepts the last reply on tick 41 and collides before tick 42', () => {
  for (const answer of [true, false]) {
    const { s, tin } = missed(0.25);
    assert.equal(
      playButtons(s, 'R').find((e) => e.type === 'clang')?.uid,
      tin.uid,
    );
    const deadline = s.step + 41;
    while (s.step < deadline - 1) playButtons(s);
    assert.equal(s.tally.hurts, 0);
    const out = answer ? playButtons(s, 'R') : playButtons(s);
    const reaction = answer ? 'hit' : 'hurt';
    assert.equal(
      out.some((e) => e.type === reaction && e.uid === tin.uid),
      true,
    );
    assert.equal(s.tally.hurts, answer ? 0 : 1);
  }
});

void test('an overtime helmet braces at the first tick of the ring and ignores an earlier miss on translated clocks', () => {
  for (const tick of [1, 17, 7001]) {
    for (const lead of [108, 109]) {
      const s = stageWave(37);
      s.step = tick - 1;
      s.time = s.step * STEP;
      const tin = marchingSheep(s, (tick + lead) * STEP, 1);
      tin.hard = true;
      assert.equal(
        playButtons(s, 'R').find((e) => e.type === 'kick')?.grade,
        'whiff',
      );
      while (s.step < tick + lead - 1) playButtons(s);
      const out = playButtons(s, 'R');
      const reaction = lead === 108 ? 'clang' : 'hit';
      assert.equal(
        out.some((e) => e.type === reaction && e.uid === tin.uid),
        true,
      );
      assert.equal(s.tally.hits, lead === 108 ? 0 : 1);
    }
  }
});
