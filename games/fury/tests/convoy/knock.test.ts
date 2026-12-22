import assert from 'node:assert/strict';
import test from 'node:test';
import { tinGuard } from '../../src/sim/combat/carry';
import { deflects } from '../../src/sim/combat/blast';
import { specialCharge, specialReady } from '../../src/sim/combat/charge';
import { KICK_LOCK, NEVER, STEP } from '../../src/sim/tuning';
import { specialCost } from '../../src/sim/types/special';
import { marchingSheep, playButtons } from '../combat/entrants';
import { bossBout, bossPunch, dislodge } from '../combat/late-cast';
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
  s.tally.hits = specialCost(s.stop) - 1;
  assert.equal(deflects(s, tin, 'drive'), true);
  assert.equal(tinGuard(s, tin), 'braced');
  const out = playButtons(s, 'R');
  assert.equal(out.find((e) => e.type === 'clang')?.uid, tin.uid);
  assert.equal(tinGuard(s, tin), 'open');
  assert.equal(tinGuard(s, next), 'braced');
  assert.equal(tin.at, s.time + KICK_LOCK);
  assert.equal(specialCharge(s), specialCost(s.stop) - 1);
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

void test('a level forty lunge braces just for a miss seen during its charge and still accepts the buffered reply', () => {
  for (const miss of [243, 244, 245]) {
    const { s, host } = bossBout(39);
    assert.equal(host.actor, 'frostbite');
    assert.equal(
      bossPunch(s, miss, 'R').find((e) => e.type === 'kick')?.grade,
      'whiff',
    );
    const first = bossPunch(s, 298, 'R');
    if (miss === 243) {
      assert.equal(first.find((e) => e.type === 'hit')?.uid, host.uid);
      continue;
    }
    assert.equal(first.find((e) => e.type === 'clang')?.uid, host.uid);
    assert.equal(host.at, s.pony.locks[1]);
    bossPunch(s, 299, 'R');
    while (s.step < 306) playButtons(s);
    assert.equal(playButtons(s).find((e) => e.type === 'hit')?.uid, host.uid);
    assert.equal(s.tally.hurts, 0);
  }
});

void test('a clanged overdue armored heart stays on the ground while the returning hoof recovers', () => {
  const { s, host } = bossBout(36);
  dislodge(s, host);
  const missedHeart = bossPunch(s, 557, 'L');
  assert.equal(missedHeart.find((e) => e.type === 'kick')?.grade, 'whiff');
  const out = bossPunch(s, 597, 'L');
  const egg = s.enemies.find((e) => e.owner === host.uid);
  if (!egg) assert.fail('Missing dislodged heart');
  assert.equal(egg.actor, 'beatingHeart');
  assert.equal(egg.path.type, 'lob');
  assert.equal(out.find((e) => e.type === 'clang')?.uid, egg.uid);
  assert.equal(egg.at, s.time);
  const y = egg.y;
  while (s.step < 605) {
    playButtons(s);
    assert.equal(egg.y, y);
  }
  const reply = bossPunch(s, 606, 'L');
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

function tower(
  level: number,
  riders: number,
  tries = 0,
  offset = 0,
  side: 1 | -1 = 1,
) {
  const s = stageWave(level);
  s.step = offset;
  s.time = offset * STEP;
  s.checkpoint.tries = tries;
  const tin = marchingSheep(s, s.time + 0.25, side);
  tin.v = 450;
  tin.size = 1.4;
  tin.hard = true;
  if (riders) tin.riders = riders;
  const hit = side === 1 ? 'R' : 'L';
  const play = (tick: number, press: boolean | 'turn' = true) => {
    while (s.step < offset + tick - 1) playButtons(s);
    if (press === 'turn') return playButtons(s, side === 1 ? 'L' : 'R');
    return press ? playButtons(s, hit) : playButtons(s);
  };
  return { s, tin, play };
}

void test('the third tap only appears on a marked approach, after the first thirty levels, and peels away after one clang', () => {
  for (const [level, riders, tries, taps] of [
    [30, 4, 0, 2],
    [31, 4, 0, 3],
    [31, 0, 0, 2],
    [31, 4, 1, 2],
    [39, 0, 0, 3],
    [61, 5, 4, 2],
    [61, 6, 4, 3],
    [73, 5, 4, 3],
    [97, 4, 5, 3],
  ] as const) {
    const { s, tin, play } = tower(level, riders, tries);
    play(11);
    const clash = play(28);
    assert.equal(clash.find((e) => e.type === 'clang')?.uid, tin.uid);
    assert.equal(tin.dent, taps === 3 ? true : undefined);
    assert.equal(tinGuard(s, tin), taps === 3 ? 'braced' : 'open');
    assert.equal(s.tally.hits, 0);
    assert.equal(s.tally.whiffs, 1);
  }
});

void test('a sixth rider at level sixty one remembers the early miss on Again while five allow an ordinary counter', () => {
  const plain = tower(61, 5, 4);
  const tall = tower(61, 6, 4);
  plain.play(1);
  tall.play(1);
  assert.equal(
    plain.play(28).find((e) => e.type === 'hit')?.uid,
    plain.tin.uid,
  );
  assert.equal(
    tall.play(28).find((e) => e.type === 'clang')?.uid,
    tall.tin.uid,
  );
  assert.equal(tall.tin.dent, true);
  assert.equal(tinGuard(tall.s, tall.tin), 'braced');
});

void test('a dented hat gives either hoof its last kick on the same frame as the collision across translated clocks', () => {
  for (const [level, ticks, away] of [
    [31, 22, false],
    [49, 19, 'turn'],
    [73, 17, 'turn'],
    [104, 17, 'turn'],
    [49, 25, false],
    [73, 25, false],
    [104, 25, false],
  ] as const) {
    for (const offset of [0, 7599, 885303])
      for (const answer of [true, false]) {
        const { s, tin, play } = tower(level, 6, 0, offset, offset ? 1 : -1);
        play(1);
        play(28);
        assert.equal(play(56).find((e) => e.type === 'clang')?.uid, tin.uid);
        assert.equal(tinGuard(s, tin), 'open');
        assert.equal(s.tally.hits, 0);
        play(66, away);
        play(55 + ticks, false);
        assert.equal(s.tally.hurts, 0);
        const events = play(56 + ticks, answer);
        const touch = events.find((e) => e.type === 'hit' || e.type === 'hurt');
        assert.equal(touch?.type, answer ? 'hit' : 'hurt');
        assert.equal(touch?.uid, tin.uid);
        assert.equal(s.tally.hurts, answer ? 0 : 1);
      }
  }
});

void test('a clean opening, a buffered triple and a rampage all clear a reinforced guard without a forced POWER command', () => {
  const clean = tower(104, 6);
  const first = clean.play(30);
  assert.equal(first.find((e) => e.type === 'hit')?.uid, clean.tin.uid);
  assert.equal(clean.tin.dent, undefined);
  const { s, tin, play } = tower(104, 6);
  play(1);
  play(28);
  play(29);
  assert.equal(play(37, false).find((e) => e.type === 'clang')?.uid, tin.uid);
  play(38);
  assert.equal(play(46, false).find((e) => e.type === 'hit')?.uid, tin.uid);
  assert.equal(s.tally.hurts, 0);
  const angry = tower(104, 6);
  angry.play(1);
  angry.s.meter.until = angry.s.time + 1;
  assert.equal(
    angry.play(28).find((e) => e.type === 'hit')?.uid,
    angry.tin.uid,
  );
  assert.equal(angry.s.tally.hurts, 0);
});

void test('only heavy helmeted loads crush a full late pony and even six riders cannot kill an unwounded pony in one hit', () => {
  for (const turn of [true, false])
    for (const [level, riders, hearts, max, remaining] of [
      [84, 6, 3, 3, 2],
      [85, 5, 3, 3, 2],
      [85, 6, 3, 3, 1],
      [97, 5, 3, 3, 1],
      [97, 4, 3, 3, 2],
      [101, 6, 2, 3, 1],
      [101, 6, 2, 2, 1],
    ] as const) {
      const { s, play } = tower(level, riders);
      play(1);
      play(28);
      play(56);
      s.pony.hearts = hearts;
      s.pony.maxHearts = max;
      s.pony.mendAt = NEVER;
      play(66, turn ? 'turn' : false);
      assert.equal(
        play(turn ? 73 : 81, false).find((e) => e.type === 'hurt')?.hearts,
        remaining,
      );
      assert.equal(s.tally.hurts, 1);
    }
  const plain = tower(101, 6);
  plain.tin.hard = false;
  assert.equal(plain.play(62, false).find((e) => e.type === 'hurt')?.hearts, 2);
});

void test('a five-decker hits just as hard at level 110 when neither hoof tries to fight back', () => {
  for (const side of [-1, 1] as const) {
    for (const tries of [0, 5]) {
      const idle = tower(110, 5, tries, 0, side);
      const deflected = tower(110, 5, tries, 0, side);
      deflected.play(1);
      assert.equal(
        deflected.play(28).find((e) => e.type === 'clang')?.uid,
        deflected.tin.uid,
      );
      const first = idle.play(62, false).find((e) => e.type === 'hurt');
      assert.equal(first?.hearts, 1);
      while (!deflected.s.tally.hurts && deflected.s.step < 120)
        playButtons(deflected.s);
      assert.equal(deflected.s.tally.hurts, 1);
      assert.equal(deflected.s.pony.hearts, first.hearts);
    }
  }
});
