import assert from 'node:assert/strict';
import test from 'node:test';
import { specialCost } from '../../src/sim/types/special';
import { CHORD_TICKS } from '../../src/sim/footwork';
import type { FuryAction } from '../../src/sim/def';
import { bossTrack, lapRate, trackBeat } from '../../src/sim/chart/music';
import { STEP } from '../../src/sim/tuning';
import { specialCharge, specialReady } from '../../src/sim/combat/charge';
import type { FuryState, FuryEvent } from '../../src/sim/types/types';
import {
  lessonWave,
  checkBankedTap,
  marchingSheep,
  playButtons,
  kickingSides,
} from '../combat/entrants';

function setup(hits = specialCost(196)) {
  const s = lessonWave(197);
  s.tally.hits = hits;
  s.grid.beat = 1 / 3;
  marchingSheep(s, 30, 1);
  return s;
}
function acts(events: FuryEvent[]) {
  return events.filter((e) => e.type === 'special' && e.stage === 'fire');
}
function wait(s: FuryState, to: number) {
  while (s.step < to && s.phase !== 'dead')
    assert.deepEqual(acts(playButtons(s)), []);
}
function left(s: FuryState) {
  const base = s.step;
  playButtons(s, 'L');
  wait(s, base + 20);
  playButtons(s, 'L');
  wait(s, base + 40);
  playButtons(s, 'P');
  wait(s, base + 60);
}

void test('SP at either order preserves all gold including the last legal overlap tick outside a recipe', () => {
  for (const order of ['SP', 'PS'])
    for (const gap of [0, 1, 5, 8]) {
      const s = setup();
      const first = order === 'SP' ? 'sDown' : 'P';
      const last =
        order === 'SP'
          ? ({ key: 'P', held: 'S' } as const)
          : ({ key: 'S', held: 'P' } as const);
      if (gap) {
        assert.deepEqual(acts(playButtons(s, first)), []);
        wait(s, gap);
        assert.deepEqual(acts(playButtons(s, last)), []);
      } else assert.deepEqual(acts(playButtons(s, first, last)), []);
      assert.deepEqual(acts(playButtons(s, 'sUp')), []);
      wait(s, 22);
      assert.equal(specialReady(s), true);
      assert.equal(s.tally.lastSpecial, undefined);
    }
});

void test('a solo charged S resolves on release or eight steps after down and can answer a lethal arrival on its original tick', () => {
  for (const release of [0, 1, 5, 8, 100]) {
    const s = setup();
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
      assert.equal(acts(events).length, step === fire ? 1 : 0);
    }
    assert.equal(s.tally.lastSpecial?.uses, 1);
    assert.equal(s.meter.special?.startTick, fire);
  }
});

void test('a canceled, unearned or chord-bound S cannot borrow charge, protection or a future wave', () => {
  for (const stop of ['cancel', 'sUp', 'overlap']) {
    const s = setup(stop === 'sUp' ? specialCost(196) - 1 : specialCost(196));
    marchingSheep(s, s.time - 0.27, -1);
    assert.deepEqual(acts(playButtons(s, 'sDown')), []);
    s.tally.hits = specialCost(s.stop);
    const events =
      stop === 'overlap'
        ? playButtons(s, { key: 'P', held: 'S' })
        : playButtons(s, stop === 'cancel' ? 'cancel' : 'sUp');
    assert.deepEqual(acts(events), []);
    wait(s, 22);
    assert.equal(s.tally.hurts, 1);
    assert.equal(specialCharge(s), specialCost(s.stop));
  }
  const s = setup();
  playButtons(s, 'sDown');
  s.enemies.length = 0;
  playButtons(s);
  assert.equal(s.phase, 'lull');
  assert.deepEqual(acts(playButtons(s, 'sUp')), []);
  wait(s, 60);
  assert.equal(s.meter.special, undefined);
});

void test('a keyboard or thumb kick never waits behind S and P or S never count for a crowd detonation', () => {
  const s = setup();
  marchingSheep(s, STEP, -1);
  const events = playButtons(s, 'sDown', 'L', { key: 'R', held: 'L' });
  assert.deepEqual(kickingSides(events), [-1, 1]);
  assert.equal(s.tally.hits, specialCost(s.stop) + 1);
  assert.deepEqual(
    s.pony.flurry?.map((t) => t.side),
    [-1, 1],
  );
  assert.deepEqual(acts(playButtons(s, 'sUp')), [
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
    const s = setup();
    left(s);
    assert.deepEqual(acts(playButtons(s, 'sDown')), []);
    wait(s, s.step + CHORD_TICKS - 1);
    const events =
      end === 'chord'
        ? playButtons(s, { key: 'P', held: 'S' })
        : end === 'timeout'
          ? playButtons(s)
          : playButtons(s, end === 'sUp' ? 'sUp' : 'cancel');
    assert.equal(
      acts(events).length,
      end === 'sUp' || end === 'timeout' ? 1 : 0,
    );
    assert.equal(specialCharge(s), specialCost(s.stop));
    assert.equal(s.tally.lastSpecial, undefined);
  }
});

void test('a mistimed POWER phrase consumes only the failed finish and the next lone special still fires', () => {
  const s = setup();
  left(s);
  wait(s, s.step + 30);
  assert.deepEqual(acts(playButtons(s, 'sDown', 'sUp')), []);
  assert.equal(specialReady(s), true);
  const events = playButtons(s, 'sDown', 'sUp');
  assert.deepEqual(acts(events), [
    { type: 'special', stage: 'fire', id: 'quake' },
  ]);
});

void test('a failed command with no POWER input cannot shadow a normal S during rapid kicks', () => {
  const s = setup();
  for (const key of ['L', 'R', 'R', 'L'] as const) {
    playButtons(s, key);
    wait(s, s.step + 18);
  }
  assert.deepEqual(acts(playButtons(s, 'sDown', 'sUp')), [
    { type: 'special', stage: 'fire', id: 'quake' },
  ]);
});

void test('a second distinct S after the earning hoof in one tick remains legal but a held S cannot spend the new credit', () => {
  for (const again of [false, true]) {
    const s = setup(specialCost(196) - 1);
    marchingSheep(s, STEP, -1);
    const result = again
      ? playButtons(s, 'sDown', 'sUp', 'L', 'sDown', 'sUp')
      : playButtons(s, 'sDown', 'L', 'sUp');
    assert.equal(acts(result).length, again ? 1 : 0);
    assert.equal(s.tally.hits, specialCost(s.stop));
  }
});

void test('a POWER press during another act cannot start a phrase or spend ordinary gold on the first tick after the act', () => {
  const s = setup();
  left(s);
  playButtons(s, 'S');
  const start = s.step;
  wait(s, start + 166);
  playButtons(s, 'P');
  const events = playButtons(s, 'sDown', 'sUp');
  assert.equal(specialReady(s), true);
  assert.deepEqual(acts(events), []);
  assert.equal(s.footwork, undefined);
});

void test('a split SP in the boot keeps its final S from spending gold without granting a move or rescuing a hit', () => {
  for (const order of ['PS', 'SP']) {
    const s = setup();
    s.grid.beat = 60 / 206;
    for (const [tick, key] of [
      [1, 'L'],
      [13, 'L'],
      [33, 'P'],
      [61, 'R'],
      [65, 'P'],
    ] as const) {
      wait(s, tick - 1);
      playButtons(s, key);
    }
    wait(s, 92);
    if (order === 'PS') {
      playButtons(s, 'R', 'P');
      wait(s, 104);
      playButtons(s, 'sDown');
      wait(s, 112);
      playButtons(s, 'sUp');
    } else {
      playButtons(s, 'R', 'sDown');
      wait(s, 100);
      playButtons(s, 'sUp', 'P');
    }
    wait(s, 116);
    marchingSheep(s, s.time - 0.27, -1);
    assert.deepEqual(acts(playButtons(s, 'sDown')), []);
    assert.equal(s.tally.hurts, 1);
    wait(s, 124);
    assert.deepEqual(acts(playButtons(s, 'sUp')), []);
    assert.equal(specialReady(s), true);
    assert.equal(s.meter.resting, undefined);
    assert.equal(acts(playButtons(s, 'sDown', 'sUp'))[0]?.id, 'quake');
  }
});

void test('a slow S first phrase after the earlier POWER expired protects the broken pair and expires after its own slot', () => {
  for (const delay of [0, 240, 241]) {
    const s = setup();
    s.grid.beat = 60 / 108;
    for (const [tick, key] of [
      [1, 'L'],
      [34, 'P'],
      [68, 'R'],
    ] as const) {
      wait(s, tick - 1);
      playButtons(s, key);
    }
    wait(s, 100);
    playButtons(s, 'R', { key: 'L', held: 'R' });
    wait(s, 167);
    playButtons(s, 'L');
    wait(s, 200);
    playButtons(s, 'R');
    if (delay === 241) {
      wait(s, 233);
      playButtons(s, 'P');
    }
    wait(s, 233 + delay);
    const early = playButtons(s, 'sDown', 'sUp');
    if (delay) {
      assert.equal(acts(early)[0]?.id, 'quake');
      continue;
    }
    assert.deepEqual(acts(early), []);
    wait(s, 244);
    playButtons(s, 'P');
    wait(s, 300);
    assert.deepEqual(acts(playButtons(s, 'sDown', 'sUp')), []);
    assert.equal(specialReady(s), true);
  }
});

void test('two split SP words in the same finale protect the charge through only the last intended S', () => {
  const s = setup();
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
    wait(s, tick - 1);
    assert.deepEqual(acts(playButtons(s, ...actions)), []);
  }
  assert.equal(specialReady(s), true);
  assert.equal(s.meter.resting, undefined);
  assert.equal(acts(playButtons(s, 'sDown', 'sUp'))[0]?.id, 'quake');
});

void test('a mistimed complete pattern resembling a shorter opening still releases a fresh ordinary S on the next tap', () => {
  const s = setup();
  playButtons(s, 'L');
  wait(s, 20);
  playButtons(s, 'L');
  wait(s, 40);
  playButtons(s, 'P');
  wait(s, 60);
  playButtons(s, 'R');
  wait(s, 80);
  playButtons(s, 'R', { key: 'L', held: 'R' });
  wait(s, 100);
  playButtons(s, 'P');
  wait(s, 120);
  assert.deepEqual(acts(playButtons(s, 'sDown', 'sUp')), []);
  assert.equal(acts(playButtons(s, 'sDown', 'sUp'))[0]?.id, 'quake');
});

function pressAt(s: FuryState, tick: number, ...actions: FuryAction[]) {
  wait(s, tick - 1);
  return playButtons(s, ...actions);
}

function boot() {
  const s = setup();
  s.grid.beat = trackBeat(bossTrack(80), lapRate(80));
  // The title recording's half beats fall 22.5 ticks apart. A 30 Hz
  // touch screen reports the first available frame after each.
  pressAt(s, 4, 'L');
  pressAt(s, 28, 'L');
  pressAt(s, 52, 'P');
  pressAt(s, 72, 'R');
  pressAt(s, 96, 'P');
  pressAt(s, 120, 'R');
  return s;
}

void test('a practiced boot at title speed works over the late boss song in either chord order and leaves gold intact', () => {
  for (const from of ['P', 'S']) {
    const s = boot();
    if (from === 'P') {
      pressAt(s, 140, 'P');
      pressAt(s, 144, { key: 'S', held: 'P' });
    } else {
      pressAt(s, 140, 'sDown');
      pressAt(s, 144, { key: 'P', held: 'S' });
    }
    pressAt(s, 152, 'sUp');
    pressAt(s, 164, 'sDown');
    pressAt(s, 172, 'sUp');
    assert.equal(s.meter.special?.footwork?.code, 'LLRR.LLR');
    assert.equal(specialCharge(s), specialCost(s.stop));
    assert.equal(s.tally.lastSpecial, undefined);
  }
});

void test('a title speed boot with two separate touches instead of a chord saves the bank for the very next tap', () => {
  for (const gap of [8, 12]) {
    const s = boot();
    pressAt(s, 140, 'P');
    pressAt(s, 140 + gap, 'sDown');
    pressAt(s, 148 + gap, 'sUp');
    pressAt(s, 164, 'sDown');
    pressAt(s, 172, 'sUp');
    assert.equal(s.meter.special, undefined);

    assert.equal(specialCharge(s), specialCost(s.stop));
    checkBankedTap(s);
  }
});
