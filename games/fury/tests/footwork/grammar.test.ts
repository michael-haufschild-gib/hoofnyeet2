import assert from 'node:assert/strict';
import test from 'node:test';
import { STEP } from '../../src/sim/tuning';
import {
  FOOTWORK,
  CHORD_TICKS,
  judgeFootwork,
  stampFootwork,
  intermediateSpecial,
  type FootPad,
  type FootPress,
  type FootFigure,
} from '../../src/sim/footwork';

function move(code: FootFigure['code']) {
  const piece = FOOTWORK.find((p) => p.code === code);
  if (!piece) assert.fail('Missing command ' + code);
  return piece;
}
function button(key: string | undefined): FootPad {
  if (key === 'L' || key === 'R' || key === 'P' || key === 'S') return key;
  assert.fail('Unsupported physical button');
}
function variants(piece: FootFigure) {
  let rows: FootPress[][] = [[]];
  for (const { key, slot } of piece.notes) {
    const first = button(key[0]);
    const tick = slot * 20;
    const a = { key: first, tick, beat: 1 / 3 };
    if (key.length === 1) {
      for (const line of rows) line.push(a);
      continue;
    }
    const last = button(key[1]);
    const b = { ...a, key: last };
    rows = rows.flatMap((line) => [
      [...line, a, { ...b, held: first, tick: tick + 5 }],
      [...line, b, { ...a, held: last, tick: tick + 5 }],
    ]);
  }
  return rows;
}
function single(code: FootFigure['code']) {
  const line = variants(move(code))[0];
  if (!line) assert.fail('Missing input');
  return line;
}
function play(line: FootPress[]) {
  const tape: FootPress[] = [];
  let move;
  for (const edge of line) move = stampFootwork(tape, edge);
  return move;
}
const starter = move('LLRR.LL');
const boot = move('LLRR.LLR');
const sample = single('LRRL.RR');

void test('each of fifty recipes and 298 chord-order variants includes no smaller recipe even if the player forgets all timing', () => {
  const seen: string[] = [];
  assert.equal(FOOTWORK.length, 50);
  for (const piece of FOOTWORK) {
    for (const row of variants(piece)) {
      const keys = row.map((e) => e.key).join('');
      assert.equal(keys.length, piece.count);
      assert.equal(
        seen.find((s) => s.includes(keys) || keys.includes(s)),
        undefined,
        keys,
      );
      seen.push(keys);
      assert.equal(play(row), piece, keys);
      assert.equal(judgeFootwork(piece, row).kind, 'complete', keys);
    }
  }
  assert.equal(seen.length, 298);
  assert.deepEqual(
    FOOTWORK.filter((p) => p.beginner).map((p) => p.code),
    ['LLRR.LL', 'LLRR.RR'],
  );
  assert.deepEqual(
    FOOTWORK.filter((p) => p.count === 14).map((p) => p.code),
    ['LRXLL.RX', 'LRXRR.RX'],
  );
});

void test('two starter phrases use four single taps and every other move has at least seven physical downs and a rest or double strike', () => {
  for (const piece of FOOTWORK) {
    const row = piece.notes.map((n) => n.key);
    assert.deepEqual(
      row.filter((k) => k === 'S'),
      ['S'],
    );
    assert.equal(row.at(-1), 'S');
    assert.ok(row.some((k) => k === 'P' || k === 'RP'));
    for (const key of row)
      assert.ok(['L', 'R', 'P', 'LR', 'RP', 'SP', 'S'].includes(key));
    if (piece.beginner) {
      assert.equal(piece.count, 4);
      continue;
    }
    assert.ok(piece.count >= 7 && piece.count <= 14);
    assert.ok(
      row.some((k) => k.length > 1) || piece.notes.some((n, i) => n.slot > i),
    );
  }
  assert.deepEqual(
    boot.notes.map((n) => n.key),
    ['L', 'L', 'P', 'R', 'P', 'R', 'SP', 'S'],
  );
});

void test('every paired word requires both overlapping fingers in either order within eight ticks and marks the absent partner for practice', () => {
  for (const row of variants(boot)) {
    const first = row[6],
      last = row[7];
    if (!first || !last) assert.fail('Missing chord');
    const partial = row.slice(0, 7);
    const missing = judgeFootwork(boot, partial, first.tick + 8);
    assert.equal(missing.kind, 'next');
    assert.equal(missing.index, 7);
    assert.equal(missing.key, last.key);
    assert.equal(missing.latest, first.tick + 8);
    assert.equal(judgeFootwork(boot, partial, first.tick + 9).kind, 'late');
    const unheld = { key: last.key, tick: last.tick, beat: last.beat };
    assert.equal(play([...partial, unheld, ...row.slice(8)]), undefined);
    for (const gap of [0, 1, CHORD_TICKS, 9]) {
      const line: FootPress[] = [
        ...partial,
        { ...last, tick: first.tick + gap },
        ...row.slice(8),
      ];
      assert.equal(play(line), gap === 9 ? undefined : boot);
      assert.equal(
        judgeFootwork(boot, line).kind,
        gap === 9 ? 'late' : 'complete',
      );
    }
  }
});

void test('practice and live agree on the earliest and latest solo finish and reject either neighbouring tick', () => {
  const end = sample.at(-1);
  if (!end) assert.fail('Missing S');
  for (const [tick, kind] of [
    [123, 'early'],
    [124, 'complete'],
    [156, 'complete'],
    [157, 'late'],
  ] as const) {
    const row: FootPress[] = [...sample.slice(0, -1), { ...end, tick }];
    assert.equal(judgeFootwork(move('LRRL.RR'), row).kind, kind);
    assert.equal(play(row)?.code, kind === 'complete' ? 'LRRL.RR' : undefined);
  }
});

void test('a rest must last beyond the ordinary half beat and an extra press, wrong key or duplicate cannot fill it', () => {
  const piece = move('LRRL.RR');
  const changed = (tick: number) =>
    sample.map((p, i) => (i === 4 ? { ...p, tick } : p));
  assert.equal(judgeFootwork(piece, changed(84)).kind, 'early');
  assert.equal(judgeFootwork(piece, changed(85)).kind, 'complete');
  assert.equal(play(sample.map((p, i) => ({ ...p, tick: i * 20 }))), undefined);
  const wrong = sample.map(
    (p, i): FootPress => (i === 4 ? { ...p, key: 'R' } : p),
  );
  assert.equal(judgeFootwork(piece, wrong).kind, 'wrong');
  const double = sample.flatMap((p, i) => (i === 4 ? [p, p] : [p]));
  assert.equal(play(double), undefined);
  assert.equal(
    play([...double, ...sample.map((p) => ({ ...p, tick: p.tick + 220 }))]),
    piece,
  );
});

void test('a queued hold never adds a down, a repeated S cannot earn twice and cancellation discards the partial score', () => {
  const tape: FootPress[] = [];
  const first = single(starter.code);
  const last = first.at(-1);
  if (!last) assert.fail('Missing S');
  for (const edge of first.slice(0, 2)) stampFootwork(tape, edge);
  assert.equal(judgeFootwork(starter, tape, 60).kind, 'next');
  assert.equal(judgeFootwork(starter, tape, 61).kind, 'late');
  tape.length = 0;
  for (const edge of first.slice(2))
    assert.equal(stampFootwork(tape, edge), undefined);
  for (const edge of first.slice(0, -1)) stampFootwork(tape, edge);
  assert.equal(stampFootwork(tape, last), starter);
  assert.equal(stampFootwork(tape, last), undefined);
  assert.equal(stampFootwork(tape, { ...last, tick: 61 }), undefined);
});

void test('all command rows retain their opening tempo across song changes on 30 and 60 Hz screens', () => {
  for (const rate of [30, 60]) {
    const frame = 120 / rate;
    for (const piece of FOOTWORK) {
      for (const row of variants(piece)) {
        const line = row.map((p, i) => ({
          ...p,
          tick: Math.ceil((p.tick + 7 + (i % 3)) / frame) * frame,
          beat: i ? 0.48 : p.beat,
        }));
        assert.equal(play(line), piece, piece.code);
      }
    }
  }
});

void test('a noisy alternating opening cannot synthesize a chord, a third button, or an easier claim inside a longer attempt', () => {
  for (const piece of FOOTWORK) {
    const row = single(piece.code);
    const head: FootPress = { key: 'R', tick: -8, beat: 1 / 3 };
    assert.equal(play([head, ...row]), piece);
    const end = row.at(-1);
    if (!end) assert.fail('Missing finale');
    for (const held of ['L', 'P', 'R'] as const)
      assert.equal(play([...row.slice(0, -1), { ...end, held }]), undefined);
    for (const [i, p] of row.entries()) {
      if (!p.held) continue;
      const unheld = { key: p.key, tick: p.tick, beat: p.beat };
      assert.equal(
        play([...row.slice(0, i), unheld, ...row.slice(i + 1)]),
        undefined,
      );
    }
  }
});

function score(beat: number, row: readonly (readonly [number, FootPad])[]) {
  return play(row.map(([tick, key]) => ({ tick, key, beat })))?.code;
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
    const set = single('LLRR.LLR')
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
