import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CHORD_TICKS,
  FOOTWORK,
  judgeFootwork,
  stampFootwork,
  type FootPress,
  type FootFigure,
} from '../../src/sim/footwork';
import {
  TITLE_TRACK,
  bossTrack,
  lapRate,
  trackBeat,
} from '../../src/sim/chart/music';
import { HOME_CASTS } from '../../src/sim/content/companies';
import { STEP } from '../../src/sim/tuning';
import { FOOTWORK_BILL, FOOTWORK_FAMILIES } from '../../src/content/footwork';
import {
  finishPractice,
  advancePractice,
  earnedSide,
  MOVE_CALLS,
  PracticeFingers,
  pressedSigns,
  moveStrip,
  practiceKey,
  practiceMouse,
  practicePress,
  practicePrompt,
  type PracticeTurn,
} from '../../src/ui/moves/rehearsal';

const first = FOOTWORK[0];
if (!first) throw new Error('Missing opening figure');
const beat = 60 / 144;
const idle: PracticeTurn = { mode: 'ready' };

function edges(
  figure: FootFigure,
  tempo: number,
  swapped = false,
  phase?: number,
) {
  const hands = new PracticeFingers();
  const result: FootPress[] = [];
  for (const [slot, cell] of moveStrip(figure).entries()) {
    const keys = [...MOVE_CALLS[cell.key].pads];
    if (swapped) keys.reverse();
    const tap = (slot * tempo) / (2 * STEP);
    const tick =
      240 +
      (phase === undefined
        ? Math.round(tap)
        : 4 * Math.ceil((phase + tap) / 4));
    for (const [offset, key] of keys.entries()) {
      const pressed = tick + offset * (phase === undefined ? 1 : 4);
      const edge = hands.down(key, key, pressed * STEP * 1000, tempo);
      if (!edge) throw new Error('Repeat during chord');
      result.push(edge);
    }
    for (const key of keys) hands.up(key);
  }
  return result;
}

function matchLive(figure: FootFigure, inputs: FootPress[]) {
  const tape: FootPress[] = [];
  let play: PracticeTurn = idle;
  let count = 0;
  for (const edge of inputs) {
    assert.equal(earnedSide(figure, play), null);
    play = practicePress(figure, play, edge);
    const live = stampFootwork(tape, edge);
    if (!('call' in play)) throw new Error('No practice receipt');
    assert.deepEqual(play.call, judgeFootwork(figure, tape, edge.tick));
    if (live) {
      assert.equal(play.call.kind, 'complete');
      assert.equal(live, figure);
      assert.equal(earnedSide(figure, play), null);
      play = finishPractice(play);
      assert.equal(earnedSide(figure, play), figure.side);
      count++;
    }
  }
  return count;
}

void test('practice and combat accept the same fifty routines at full and half speed in both thumb orders', () => {
  let accepted = 0;
  for (const figure of FOOTWORK) {
    for (const tempo of [60 / 108, 60 / 160, 60 / (174 * 1.2), 2 * beat]) {
      accepted += matchLive(figure, edges(figure, tempo));
      accepted += matchLive(figure, edges(figure, tempo, true));
    }
  }
  assert.equal(accepted, 400);
});

void test('the book names both beginners first and preserves the fifty distinct payoffs grouped in sets of five', () => {
  assert.deepEqual(
    FOOTWORK.filter((p) => p.beginner),
    FOOTWORK.slice(0, 2),
  );
  const families = FOOTWORK.map((p) => FOOTWORK_FAMILIES[p.opening]);
  assert.deepEqual([...new Set(families)], Object.values(FOOTWORK_FAMILIES));
  for (const family of new Set(families))
    assert.equal(families.filter((group) => group === family).length, 5);
  assert.equal(
    new Set(FOOTWORK.map((p) => FOOTWORK_BILL[p.code].name)).size,
    50,
  );
  assert.equal(
    new Set(FOOTWORK.map((p) => FOOTWORK_BILL[p.code].payoff)).size,
    50,
  );
});

void test('the four physical directions give POWER the down arrow and keep three one-button-per-thumb chords in a single box', () => {
  assert.deepEqual(
    [
      MOVE_CALLS.L.arrow,
      MOVE_CALLS.P.arrow,
      MOVE_CALLS.S.arrow,
      MOVE_CALLS.R.arrow,
    ],
    ['←', '↓', '↑', '→'],
  );
  assert.deepEqual(
    [MOVE_CALLS.LR.name, MOVE_CALLS.RP.name, MOVE_CALLS.SP.name],
    ['HOOF + YEET', 'YEET + POWER', 'SPECIAL + POWER'],
  );
  assert.deepEqual(MOVE_CALLS.RP.pads, ['P', 'R']);
  assert.deepEqual(MOVE_CALLS.LR.pads, ['L', 'R']);
  assert.deepEqual(MOVE_CALLS.SP.pads, ['P', 'S']);
  for (const fig of FOOTWORK) {
    const cells = moveStrip(fig);
    assert.equal(cells.at(-1)?.end, fig.count);
    assert.equal(
      cells.slice(0, -1).some((box) => box.key === 'S'),
      false,
    );
    assert.deepEqual(
      cells.flatMap((cell) => MOVE_CALLS[cell.key].pads).length,
      fig.count,
    );
  }
});

void test('the physical keyboard map keeps W for SPECIAL, E for POWER and S for the right kick', () => {
  const codes = [
    'KeyA',
    'KeyF',
    'ArrowLeft',
    'KeyE',
    'ArrowDown',
    'KeyW',
    'ArrowUp',
    'KeyS',
    'KeyD',
    'KeyJ',
    'ArrowRight',
    'KeyX',
    'Space',
  ];
  assert.deepEqual(codes.map(practiceKey), [
    'L',
    'L',
    'L',
    'P',
    'P',
    'S',
    'S',
    'R',
    'R',
    'R',
    'R',
    null,
    null,
  ]);
});

void test('primary mouse follows the four drawn pads while wheel and secondary keep their fighter mappings', () => {
  assert.deepEqual(
    [0, 1, 2, 3].map((button) => practiceMouse('L', button)),
    ['L', 'S', 'R', null],
  );
  assert.equal(practiceMouse('R', 0), 'R');
  assert.equal(practiceMouse('S', 0), 'S');
  assert.equal(practiceMouse('P', 0), 'P');
});

void test('only overlapping fresh contacts mark the second physical press and losing focus frees every key', () => {
  const hands = new PracticeFingers();
  assert.equal(hands.down(4, 'P', 0, beat)?.held, undefined);
  assert.equal(hands.down(4, 'P', 1, beat), null);
  assert.equal(hands.down(5, 'S', 2, beat)?.held, 'P');
  hands.up(4);
  hands.up(5);
  assert.equal(hands.down(5, 'S', 3, beat)?.held, undefined);
  hands.up(5);
  assert.equal(hands.down(4, 'P', 4, beat)?.held, undefined);
  hands.clear();
  assert.equal(hands.down(4, 'P', 5, beat)?.held, undefined);
});

function chordTrial(key: 'LR' | 'RP' | 'SP') {
  const fig = FOOTWORK.find((piece) => piece.notes.some((n) => n.key === key));
  if (!fig) throw new Error('Missing chord ' + key);
  const strip = moveStrip(fig);
  const box = strip.find((cell) => cell.key === key);
  if (!box) throw new Error('Missing box');
  const keys = edges(fig, beat);
  const last = keys[box.first + 1];
  const start = keys[box.first];
  if (!last || !start) throw new Error('Missing contact');
  let waiting: PracticeTurn = idle;
  for (const edge of keys.slice(0, box.first + 1))
    waiting = practicePress(fig, waiting, edge);
  return { fig, box, waiting, last, start };
}

void test('both actual taps appear in the same box, a released finger fails, and the missed partner stays on screen', () => {
  for (const pair of ['LR', 'RP', 'SP'] as const) {
    const { fig, box, waiting, last, start } = chordTrial(pair);
    const before = MOVE_CALLS[start.key].arrow;
    const after = MOVE_CALLS[last.key].arrow;
    assert.equal(pressedSigns(waiting, box.first, box.end), before);
    assert.match(
      practicePrompt(fig, waiting),
      new RegExp(MOVE_CALLS[last.key].name),
    );
    const expiry = advancePractice(
      fig,
      waiting,
      start.tick + CHORD_TICKS + 1,
      beat,
    );
    assert.match(practicePrompt(fig, expiry), /late/i);
    assert.equal(practicePress(fig, expiry, last), expiry);
    const miss = practicePress(fig, waiting, {
      key: last.key,
      tick: last.tick,
      beat,
    });
    assert.match(practicePrompt(fig, miss), /together|overlap/i);
    assert.equal(earnedSide(fig, miss), null);
    const hit = practicePress(fig, waiting, last);
    assert.equal(pressedSigns(hit, box.first, box.end), before + after);
  }
});

void test('a demo never earns an act and stops as soon as a physical press takes over', () => {
  const demo: PracticeTurn = { mode: 'watch', start: 240, slot: 0 };
  assert.equal(earnedSide(first, demo), null);
  assert.match(practicePrompt(first, demo), /Box 1/);
  assert.equal(
    practicePress(first, demo, { key: 'L', tick: 245, beat }).mode,
    'play',
  );
  assert.deepEqual(advancePractice(first, demo, 2400, beat), idle);
});

void test('a wrong opening names the actual button and keeps that first mistake through a trailing press', () => {
  const wrong = practicePress(first, idle, { key: 'S', tick: 0, beat });
  assert.match(practicePrompt(first, wrong), /Box 1.*SPECIAL/);
  assert.equal(pressedSigns(wrong, 0, 1), '↑');
  assert.equal(earnedSide(first, wrong), null);
  assert.equal(
    practicePress(first, wrong, { key: 'L', tick: 19, beat }),
    wrong,
  );
});

void test('a final SPECIAL waits for release or the overlap deadline and an overlapping POWER prevents the performance', () => {
  const tape = edges(first, beat);
  const last = tape.at(-1);
  if (!last) throw new Error('Missing final SPECIAL');
  let trial: PracticeTurn = idle;
  for (const edge of tape) trial = practicePress(first, trial, edge);
  assert.equal(earnedSide(first, trial), null);
  assert.equal(earnedSide(first, finishPractice(trial)), first.side);
  const early = advancePractice(
    first,
    trial,
    last.tick + CHORD_TICKS - 1,
    beat,
  );
  assert.equal(earnedSide(first, early), null);
  const rejected = practicePress(first, early, {
    key: 'P',
    held: 'S',
    tick: last.tick + CHORD_TICKS,
    beat,
  });
  assert.equal(earnedSide(first, rejected), null);
  assert.match(practicePrompt(first, rejected), /SPECIAL alone/);
  assert.equal(pressedSigns(rejected, 3, 4), '↑↓');
  const won = advancePractice(first, trial, last.tick + CHORD_TICKS, beat);
  assert.equal(earnedSide(first, won), first.side);
});

function enterAtTempo(inputs: FootPress[], song: number) {
  const tape: FootPress[] = [];
  let result;
  for (const press of inputs)
    result = stampFootwork(tape, { ...press, beat: song });
  return result?.code;
}

void test('each title figure survives the first touch straddling a 30 Hz frame across the tour', () => {
  const title = trackBeat(TITLE_TRACK, 1);
  const songs = new Set<number>();
  for (const stop of [0, 12, 24, 36, 48]) {
    const lap = lapRate(stop);
    for (const { music, rate } of HOME_CASTS) {
      songs.add(trackBeat(music, rate * lap));
      songs.add(trackBeat(music, rate * lap * 1.1));
    }
    for (const act of [0, 4, 8])
      songs.add(trackBeat(bossTrack(stop + act), lap));
  }
  for (const figure of FOOTWORK) {
    for (let phase = 0; phase < 4; phase += 0.5) {
      const taps = edges(figure, title, phase % 1 === 0, phase);
      assert.equal(matchLive(figure, taps), 1);
      for (const song of songs)
        assert.equal(
          enterAtTempo(taps, song),
          figure.code,
          JSON.stringify({ song, phase }),
        );
    }
  }
});
