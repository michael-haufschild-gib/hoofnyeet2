import assert from 'node:assert/strict';
import test from 'node:test';
import { settledTap } from '../rhythm/fingering';
import { specialCost } from '../../src/sim/types/special';
import { CHORD_TICKS } from '../../src/sim/footwork';
import { STEP } from '../../src/sim/tuning';
import { specialCharge, specialReady } from '../../src/sim/combat/charge';
import type { FuryState } from '../../src/sim/types/types';
import {
  commandArena,
  advanceQuietly,
  specialFires,
  marchingSheep,
  playButtons,
  kickingSides,
} from '../combat/entrants';

function assertNextTapSpendsBank(s: FuryState) {
  assert.equal(specialReady(s), true);
  assert.equal(s.meter.resting, undefined);
  assert.equal(specialFires(settledTap(s))[0]?.id, 'quake');
}

function left(s: FuryState) {
  const base = s.step;
  playButtons(s, 'L');
  advanceQuietly(s, base + 20);
  playButtons(s, 'L');
  advanceQuietly(s, base + 40);
  playButtons(s, 'P');
  advanceQuietly(s, base + 60);
}

void test('SP at either order preserves all gold including the last legal pair tick outside a recipe', () => {
  for (const order of ['SP', 'PS'])
    for (const gap of [0, 1, 3, 4]) {
      const s = commandArena();
      const first = order === 'SP' ? 'sDown' : 'P';
      const last =
        order === 'SP'
          ? ({ key: 'P', held: 'S' } as const)
          : ({ key: 'S', held: 'P' } as const);
      if (gap) {
        assert.deepEqual(specialFires(playButtons(s, first)), []);
        advanceQuietly(s, gap);
        assert.deepEqual(specialFires(playButtons(s, last)), []);
      } else assert.deepEqual(specialFires(playButtons(s, first, last)), []);
      assert.deepEqual(specialFires(playButtons(s, 'sUp')), []);
      advanceQuietly(s, 22);
      assert.equal(specialReady(s), true);
      assert.equal(s.tally.lastSpecial, undefined);
    }
});

void test('a charged S waits four ticks even after release and can answer a lethal arrival on its original tick', () => {
  for (const release of [0, 1, 3, 4, 100]) {
    const s = commandArena();
    s.pony.hearts = 1;
    s.pony.mendAt = 100;
    marchingSheep(s, s.time - 0.27, -1);
    const fire = 5;
    for (let step = 1; step <= fire; step++) {
      const input = step === 1 ? (['sDown'] as const) : ([] as const);
      const events =
        step === 1 + release
          ? playButtons(s, ...input, 'sUp')
          : playButtons(s, ...input);
      assert.equal(s.pony.hearts, 1);
      assert.equal(specialFires(events).length, step === fire ? 1 : 0);
    }
    assert.equal(s.tally.lastSpecial?.uses, 1);
    assert.equal(s.meter.special?.startTick, fire);
  }
});

void test('a canceled, unearned or chord-bound S cannot borrow charge, protection or a future wave', () => {
  for (const stop of ['cancel', 'sUp', 'overlap']) {
    const s = commandArena(
      stop === 'sUp' ? specialCost(196) - 1 : specialCost(196),
    );
    marchingSheep(s, s.time - 0.27, -1);
    assert.deepEqual(specialFires(playButtons(s, 'sDown')), []);
    s.tally.hits = specialCost(s.stop);
    const events =
      stop === 'overlap'
        ? playButtons(s, { key: 'P', held: 'S' })
        : playButtons(s, stop === 'cancel' ? 'cancel' : 'sUp');
    assert.deepEqual(specialFires(events), []);
    advanceQuietly(s, 22);
    assert.equal(s.tally.hurts, 1);
    assert.equal(specialCharge(s), specialCost(s.stop));
  }
  const s = commandArena();
  playButtons(s, 'sDown');
  s.enemies.length = 0;
  playButtons(s);
  assert.equal(s.phase, 'lull');
  assert.deepEqual(specialFires(playButtons(s, 'sUp')), []);
  advanceQuietly(s, 60);
  assert.equal(s.meter.special, undefined);
});

void test('a keyboard or thumb kick never waits behind S and P or S never count for a crowd detonation', () => {
  const s = commandArena();
  marchingSheep(s, STEP, -1);
  const events = playButtons(s, 'sDown', 'L', { key: 'R', held: 'L' });
  assert.deepEqual(kickingSides(events), [-1, 1]);
  assert.equal(s.tally.hits, specialCost(s.stop) + 1);
  assert.deepEqual(
    s.pony.flurry?.map((t) => t.side),
    [-1, 1],
  );
  assert.deepEqual(specialFires(playButtons(s, 'sUp')), []);
  advanceQuietly(s, 4);
  assert.deepEqual(specialFires(playButtons(s)), [
    { type: 'special', stage: 'fire', id: 'quake' },
  ]);
  assert.equal(s.meter.special?.atHit, specialCost(s.stop));
  playButtons(s, 'P', { key: 'S', held: 'P' });
  assert.deepEqual(
    s.pony.flurry?.map((t) => t.side),
    [-1, 1],
  );
});

void test('a matched solo S fires only after confirmation while an SP at its finish cancels the launch', () => {
  for (const end of ['sUp', 'cancel', 'chord', 'timeout']) {
    const s = commandArena();
    left(s);
    assert.deepEqual(specialFires(playButtons(s, 'sDown')), []);
    advanceQuietly(s, s.step + CHORD_TICKS - 1);
    const events =
      end === 'chord'
        ? playButtons(s, { key: 'P', held: 'S' })
        : end === 'timeout'
          ? playButtons(s)
          : playButtons(s, end === 'sUp' ? 'sUp' : 'cancel');
    assert.equal(
      specialFires(events).length,
      end === 'sUp' || end === 'timeout' ? 1 : 0,
    );
    assert.equal(specialCharge(s), specialCost(s.stop));
    assert.equal(s.tally.lastSpecial, undefined);
  }
});

void test('a failed POWER finish protects gold through the last possible gap and expires one tick later', () => {
  for (const gap of [24, 42, 43]) {
    const s = commandArena();
    playButtons(s, 'R');
    playButtons(s, 'L');
    playButtons(s, 'P');
    advanceQuietly(s, s.step + gap - 1);
    const events = settledTap(s);
    if (gap <= 42) {
      assert.deepEqual(specialFires(events), []);
      assert.equal(specialReady(s), true);
    }
    assert.deepEqual(specialFires(gap <= 42 ? settledTap(s) : events), [
      { type: 'special', stage: 'fire', id: 'quake' },
    ]);
  }
});

void test('a failed command with no POWER input cannot shadow a normal S during rapid kicks', () => {
  const s = commandArena();
  for (const key of ['L', 'R', 'R', 'L'] as const) {
    playButtons(s, key);
    advanceQuietly(s, s.step + 18);
  }
  assert.deepEqual(specialFires(settledTap(s)), [
    { type: 'special', stage: 'fire', id: 'quake' },
  ]);
});

void test('a second distinct S after the earning hoof in one tick remains legal but a held S cannot spend the new credit', () => {
  for (const again of [false, true]) {
    const s = commandArena(specialCost(196) - 1);
    marchingSheep(s, STEP, -1);
    const result = again
      ? playButtons(s, 'sDown', 'sUp', 'L', 'sDown', 'sUp')
      : playButtons(s, 'sDown', 'L', 'sUp');
    assert.deepEqual(specialFires(result), []);
    advanceQuietly(s, 4);
    assert.equal(specialFires(playButtons(s)).length, again ? 1 : 0);
    assert.equal(s.tally.hits, specialCost(s.stop));
  }
});

void test('a POWER press during another act cannot start a phrase or spend ordinary gold on the first tick after the act', () => {
  const s = commandArena();
  left(s);
  playButtons(s, 'S');
  const start = s.step;
  advanceQuietly(s, start + 166);
  playButtons(s, 'P');
  const events = settledTap(s);
  assert.equal(specialReady(s), true);
  assert.deepEqual(specialFires(events), []);
  assert.equal(s.footwork, undefined);
});

void test('a split SP in the boot keeps its final S from spending gold without granting a move or rescuing a hit', () => {
  for (const order of ['PS', 'SP']) {
    const s = commandArena();
    for (const [tick, key] of [
      [1, 'L'],
      [13, 'L'],
      [33, 'P'],
      [53, 'R'],
      [73, 'P'],
    ] as const) {
      advanceQuietly(s, tick - 1);
      playButtons(s, key);
    }
    advanceQuietly(s, 92);
    if (order === 'PS') {
      playButtons(s, 'R', 'P');
      advanceQuietly(s, 104);
      playButtons(s, 'sDown');
      advanceQuietly(s, 112);
      playButtons(s, 'sUp');
    } else {
      playButtons(s, 'R', 'sDown');
      advanceQuietly(s, 100);
      playButtons(s, 'sUp', 'P');
    }
    advanceQuietly(s, 116);
    marchingSheep(s, s.time - 0.27, -1);
    assert.deepEqual(specialFires(playButtons(s, 'sDown')), []);
    assert.equal(s.tally.hurts, 1);
    advanceQuietly(s, 124);
    assert.deepEqual(specialFires(playButtons(s, 'sUp')), []);
    assertNextTapSpendsBank(s);
  }
});

void test('a failed roll stays protected past the former global timeout until a gap breaks it', () => {
  for (const gap of [24, 42, 43]) {
    const s = commandArena();
    playButtons(s, 'P');
    for (let i = 0; i < 9; i++) {
      advanceQuietly(s, s.step + 23);
      playButtons(s, 'R');
    }
    advanceQuietly(s, s.step + gap - 1);
    assert.equal(specialFires(settledTap(s)).length, gap <= 42 ? 0 : 1);
    assert.equal(specialReady(s), gap <= 42);
    if (gap <= 42) assert.equal(specialFires(settledTap(s))[0]?.id, 'quake');
  }
});

void test('two split SP words in the same finale protect the charge through only the last intended S', () => {
  const s = commandArena();
  const inputs = [
    [1, 'P'],
    [21, 'R'],
    [41, 'R', { key: 'P', held: 'R' }],
    [61, 'L', { key: 'R', held: 'L' }],
    [81, 'sDown'],
    [82, 'sUp'],
    [91, 'P'],
    [111, 'P'],
    [131, 'L', { key: 'R', held: 'L' }],
    [151, 'P'],
    [161, 'sDown'],
    [162, 'sUp'],
  ] as const;
  for (const [tick, ...actions] of inputs) {
    advanceQuietly(s, tick - 1);
    assert.deepEqual(specialFires(playButtons(s, ...actions)), []);
  }
  advanceQuietly(s, 180);
  assert.deepEqual(specialFires(settledTap(s)), []);
  assertNextTapSpendsBank(s);
});

void test('a rapid command with an extra key protects the failed finish and releases the next ordinary tap', () => {
  const s = commandArena();
  playButtons(s, 'L');
  advanceQuietly(s, 20);
  playButtons(s, 'L');
  advanceQuietly(s, 40);
  playButtons(s, 'P');
  advanceQuietly(s, 60);
  playButtons(s, 'R');
  advanceQuietly(s, 80);
  playButtons(s, 'R', { key: 'L', held: 'R' });
  advanceQuietly(s, 100);
  playButtons(s, 'R', 'P');
  advanceQuietly(s, 120);
  assert.deepEqual(specialFires(settledTap(s)), []);
  assert.equal(specialFires(settledTap(s))[0]?.id, 'quake');
});
