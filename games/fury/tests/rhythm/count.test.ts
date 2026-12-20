import assert from 'node:assert/strict';
import test from 'node:test';
import { STEP } from '../../src/sim/tuning';
import {
  FOOTWORK,
  intermediateSpecial,
  type FootPad,
  type FootPress,
} from '../../src/sim/footwork';
import { stampPhrase, fingerings, firstFingering } from './fingering';

function score(beat: number, row: readonly (readonly [number, FootPad])[]) {
  return stampPhrase(row.map(([tick, key]) => ({ tick, key, beat })))?.code;
}

function eggs(beat: number, penultimate: number, finish: number) {
  return score(beat, [
    [0, 'L'],
    [23, 'R'],
    [45, 'R'],
    [68, 'L'],
    [113, 'P'],
    [penultimate, 'R'],
    [finish, 'S'],
  ]);
}

void test('title rehearsal keeps both finish boundaries against slow and fast songs and rejects the next tick outside each', () => {
  for (const beat of [60 / 120, 60 / 208.8]) {
    assert.equal(eggs(beat, 128, 141), undefined);
    assert.equal(eggs(beat, 128, 142), 'LRRL.RR');
    assert.equal(eggs(beat, 128, 174), 'LRRL.RR');
    assert.equal(eggs(beat, 128, 175), undefined);
  }
});

void test('a late finish cannot switch to title speed unless the lead-in already favors it', () => {
  assert.equal(eggs(60 / 180, 127, 157), undefined);
  assert.equal(eggs(60 / 180, 128, 157), 'LRRL.RR');
  assert.equal(eggs(60 / 180, 127, 156), 'LRRL.RR');
});

void test('a lead-in at the song tempo keeps both original starter boundaries', () => {
  for (const key of ['L', 'R'] as const) {
    const starter = (beat: number, tick: number) =>
      score(beat, [
        [0, key],
        [Math.round(beat / (2 * STEP)), key],
        [Math.round(beat / STEP), 'P'],
        [tick, 'S'],
      ]);
    const code = key === 'L' ? 'LLRR.LL' : 'LLRR.RR';
    assert.equal(starter(60 / 120, 73), undefined);
    assert.equal(starter(60 / 120, 74), code);
    assert.equal(starter(60 / 208.8, 68), code);
    assert.equal(starter(60 / 208.8, 69), undefined);
  }
});

void test('a split POWER then SPECIAL protects the rehearsed setup through both edges of its slot and no further', () => {
  for (const [beat, tick, protectedAtSlot] of [
    [60 / 108, 102, false],
    [60 / 108, 103, true],
    [60 / 208.8, 167, true],
    [60 / 208.8, 168, false],
  ] as const) {
    const set = firstFingering('LLRR.LLR')
      .slice(0, 6)
      .map((press, i) => ({
        ...press,
        beat,
        tick: i * 16,
      }));
    set.push({ tick, beat, key: 'P' }, { tick: tick + 8, beat, key: 'S' });
    assert.equal(intermediateSpecial(set, true), protectedAtSlot);
  }
});

void test('both title starters transfer to slow songs at exact ticks and on a 30 Hz screen', () => {
  for (const key of ['L', 'R'] as const) {
    const code = key === 'L' ? 'LLRR.LL' : 'LLRR.RR';
    for (const bpm of [108, 116, 124, 208.8]) {
      const beat = 60 / bpm;
      assert.equal(
        score(beat, [
          [0, key],
          [23, key],
          [45, 'P'],
          [68, 'S'],
        ]),
        code,
      );
      assert.equal(
        score(beat, [
          [4, key],
          [28, key],
          [52, 'P'],
          [72, 'S'],
        ]),
        code,
      );
    }
  }
});

void test('a transferred starter keeps one frame of tolerance per tap even at the edges of overlapping song windows', () => {
  const starter = (kick: number, power: number, end: number, bpm = 108) =>
    score(60 / bpm, [
      [0, 'L'],
      [kick, 'L'],
      [power, 'P'],
      [end, 'S'],
    ]);
  assert.equal(starter(19, 41, 64), 'LLRR.LL');
  assert.equal(starter(27, 49, 72), 'LLRR.LL');
  assert.equal(starter(18, 45, 68), undefined);
  assert.equal(starter(28, 45, 68), undefined);
  assert.equal(starter(23, 40, 68), undefined);
  assert.equal(starter(23, 50, 68), undefined);
  assert.equal(starter(23, 45, 63), undefined);
  assert.equal(starter(23, 45, 73), undefined);
  assert.equal(starter(23, 45, 67, 128), 'LLRR.LL');
  assert.equal(starter(23, 45, 69, 208.8), 'LLRR.LL');
  assert.equal(starter(23, 45, 73, 208.8), undefined);
  assert.equal(starter(23, 45, 73, 120), undefined);
  assert.equal(starter(23, 45, 68, 128), 'LLRR.LL');
});

void test('the first title rhythm keeps a 30 Hz thumb reach on fast songs and still requires both kicks and the final solo S on time', () => {
  const call = (
    repeat: number,
    power: number,
    end: number,
    key: 'L' | 'R' = 'L',
  ) =>
    score(60 / 219.648, [
      [0, key],
      [repeat, key],
      [power, 'P'],
      [end, 'S'],
    ]);
  assert.equal(call(24, 56, 68), 'LLRR.LL');
  assert.equal(call(24, 56, 64), 'LLRR.LL');
  assert.equal(call(24, 56, 72), 'LLRR.LL');
  assert.equal(call(28, 56, 68), undefined);
  assert.equal(call(24, 57, 68), undefined);
  assert.equal(call(24, 56, 73), undefined);
  assert.equal(call(24, 56, 68, 'R'), undefined);
});

function swung(line: FootPress[], bpm: number, frame: number) {
  const beat = 60 / bpm;
  return line.map((edge) => {
    const slot = Math.floor(edge.tick / 20);
    const step = Math.round((slot * 2 * beat) / (3 * STEP * frame)) * frame;
    return { ...edge, tick: step + (edge.held ? frame : 0), beat };
  });
}

void test('fast songs accept three even boxes over two beats on every score in both chord orders through a track change', () => {
  for (const bpm of [172.2, 174, 180, 190, 206.4, 208.8, 219, 225])
    for (const frame of [1, 2, 4])
      for (const piece of FOOTWORK)
        for (const row of fingerings(piece)) {
          const line = swung(row, bpm, frame).map((edge, i) =>
            i ? { ...edge, beat: 60 / 124 } : edge,
          );
          assert.equal(
            stampPhrase(line)?.code,
            piece.code,
            [piece.code, bpm, frame].join('/'),
          );
        }
});

void test('a song at 172 keeps the Boot ending outside the slower count but the next fast song hears it', () => {
  const boot = firstFingering('LLRR.LLR');
  assert.equal(stampPhrase(swung(boot, 172, 1)), undefined);
  assert.equal(stampPhrase(swung(boot, 174, 1))?.code, 'LLRR.LLR');
});

void test('a title lead into a fast boss still refuses a late last button even if it fits a slower count', () => {
  assert.equal(eggs(60 / 180, 135, 183), undefined);
  assert.equal(eggs(60 / 208.8, 135, 176), undefined);
});

void test('a 60 Hz player can cross from the second HOOF to POWER in the three-count without shifting the finish', () => {
  const call = (p: number, s: number, kick: 'L' | 'R' = 'L') =>
    score(60 / 182.7, [
      [0, kick],
      [26, kick],
      [p, 'P'],
      [s, 'S'],
    ]);
  assert.equal(call(56, 78), 'LLRR.LL');
  assert.equal(call(58, 78), 'LLRR.LL');
  assert.equal(call(59, 78), undefined);
  assert.equal(call(56, 82), 'LLRR.LL');
  assert.equal(call(56, 83), undefined);
  assert.equal(call(56, 78, 'R'), undefined);
});
