import assert from 'node:assert/strict';
import test from 'node:test';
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

function left(s: FuryState) {
  const base = s.step;
  playButtons(s, 'L');
  advanceQuietly(s, base + 20);
  playButtons(s, 'L');
  advanceQuietly(s, base + 40);
  playButtons(s, 'P');
  advanceQuietly(s, base + 60);
}

void test('SP at either order preserves all gold including the last legal overlap tick outside a recipe', () => {
  for (const order of ['SP', 'PS'])
    for (const gap of [0, 1, 5, 8]) {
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

void test('a solo charged S resolves on release or eight steps after down and can answer a lethal arrival on its original tick', () => {
  for (const release of [0, 1, 5, 8, 100]) {
    const s = commandArena();
    s.pony.hearts = 1;
    s.pony.mendAt = 100;
    marchingSheep(s, s.time - 0.27, -1);
    const fire = release ? 1 + Math.min(8, release) : 1;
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
  assert.deepEqual(specialFires(playButtons(s, 'sUp')), [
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

void test('a mistimed POWER phrase consumes only the failed finish and the next lone special still fires', () => {
  const s = commandArena();
  left(s);
  advanceQuietly(s, s.step + 30);
  assert.deepEqual(specialFires(playButtons(s, 'sDown', 'sUp')), []);
  assert.equal(specialReady(s), true);
  const events = playButtons(s, 'sDown', 'sUp');
  assert.deepEqual(specialFires(events), [
    { type: 'special', stage: 'fire', id: 'quake' },
  ]);
});

void test('a failed command with no POWER input cannot shadow a normal S during rapid kicks', () => {
  const s = commandArena();
  for (const key of ['L', 'R', 'R', 'L'] as const) {
    playButtons(s, key);
    advanceQuietly(s, s.step + 18);
  }
  assert.deepEqual(specialFires(playButtons(s, 'sDown', 'sUp')), [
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
    assert.equal(specialFires(result).length, again ? 1 : 0);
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
  const events = playButtons(s, 'sDown', 'sUp');
  assert.equal(specialReady(s), true);
  assert.deepEqual(specialFires(events), []);
  assert.equal(s.footwork, undefined);
});

void test('a split SP in the boot keeps its final S from spending gold without granting a move or rescuing a hit', () => {
  for (const order of ['PS', 'SP']) {
    const s = commandArena();
    s.grid.beat = 60 / 206;
    for (const [tick, key] of [
      [1, 'L'],
      [13, 'L'],
      [33, 'P'],
      [61, 'R'],
      [65, 'P'],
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
    assert.equal(specialReady(s), true);
    assert.equal(s.meter.resting, undefined);
    assert.equal(specialFires(playButtons(s, 'sDown', 'sUp'))[0]?.id, 'quake');
  }
});

void test('a slow S first phrase after the earlier POWER expired protects the broken pair and expires after its own slot', () => {
  for (const delay of [0, 240, 241]) {
    const s = commandArena();
    s.grid.beat = 60 / 108;
    for (const [tick, key] of [
      [1, 'L'],
      [34, 'P'],
      [68, 'R'],
    ] as const) {
      advanceQuietly(s, tick - 1);
      playButtons(s, key);
    }
    advanceQuietly(s, 100);
    playButtons(s, 'R', { key: 'L', held: 'R' });
    advanceQuietly(s, 167);
    playButtons(s, 'L');
    advanceQuietly(s, 200);
    playButtons(s, 'R');
    if (delay === 241) {
      advanceQuietly(s, 233);
      playButtons(s, 'P');
    }
    advanceQuietly(s, 233 + delay);
    const early = playButtons(s, 'sDown', 'sUp');
    if (delay) {
      assert.equal(specialFires(early)[0]?.id, 'quake');
      continue;
    }
    assert.deepEqual(specialFires(early), []);
    advanceQuietly(s, 244);
    playButtons(s, 'P');
    advanceQuietly(s, 300);
    assert.deepEqual(specialFires(playButtons(s, 'sDown', 'sUp')), []);
    assert.equal(specialReady(s), true);
  }
});

void test('two split SP words in the same finale protect the charge through only the last intended S', () => {
  const s = commandArena();
  const inputs = [
    [1, 'P'],
    [21, 'R'],
    [41, 'R', { key: 'P', held: 'R' }],
    [81, 'L', { key: 'R', held: 'L' }],
    [121, 'sDown'],
    [129, 'sUp'],
    [133, 'P'],
    [161, 'P'],
    [181, 'L', { key: 'R', held: 'L' }],
    [221, 'P'],
    [233, 'sDown'],
    [241, 'sUp'],
    [245, 'sDown', 'sUp'],
  ] as const;
  for (const [tick, ...actions] of inputs) {
    advanceQuietly(s, tick - 1);
    assert.deepEqual(specialFires(playButtons(s, ...actions)), []);
  }
  assert.equal(specialReady(s), true);
  assert.equal(s.meter.resting, undefined);
  assert.equal(specialFires(playButtons(s, 'sDown', 'sUp'))[0]?.id, 'quake');
});

void test('a mistimed complete pattern resembling a shorter opening still releases a fresh ordinary S on the next tap', () => {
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
  playButtons(s, 'P');
  advanceQuietly(s, 120);
  assert.deepEqual(specialFires(playButtons(s, 'sDown', 'sUp')), []);
  assert.equal(specialFires(playButtons(s, 'sDown', 'sUp'))[0]?.id, 'quake');
});
