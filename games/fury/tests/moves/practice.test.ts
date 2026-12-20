import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CHORD_MS,
  CHORD_TICKS,
  FOOTWORK,
  judgeFootwork,
  stampFootwork,
  type FootPress,
  type FootFigure,
} from '../../src/sim/footwork';
import { FOOTWORK_BILL, FOOTWORK_FAMILIES } from '../../src/content/footwork';
import { PracticeRoom } from '../../src/practice';
import { practiceFixture } from './fixture';
import {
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
const idle: PracticeTurn = { mode: 'ready' };

function edges(
  figure: FootFigure,
  gapMs = 150,
  swapped = false,
  originMs = 2000,
) {
  const hands = new PracticeFingers();
  const result: FootPress[] = [];
  for (const [slot, cell] of moveStrip(figure).entries()) {
    const keys = [...MOVE_CALLS[cell.key].pads];
    if (swapped) keys.reverse();
    for (const [offset, key] of keys.entries()) {
      const edge = hands.down(key, key, originMs + slot * gapMs + offset * 10);
      if (!edge) throw new Error('Repeat during chord');
      result.push(edge);
      hands.up(key);
    }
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
      play = advancePractice(figure, play, edge.tick + CHORD_TICKS + 1);
      assert.equal(earnedSide(figure, play), figure.side);
      count++;
    }
  }
  return count;
}

void test('practice and combat accept all fifty routines up to 350 ms per press in both thumb orders', () => {
  let accepted = 0;
  for (const figure of FOOTWORK) {
    for (const gapMs of [50, 100, 150, 200, 250, 300, 350]) {
      accepted += matchLive(figure, edges(figure, gapMs));
      accepted += matchLive(figure, edges(figure, gapMs, true));
    }
  }
  assert.equal(accepted, 700);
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

void test('the physical keyboard map keeps W for SPECIAL, S for POWER and D for the right kick', () => {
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
  assert.deepEqual(
    codes.map((code) => practiceKey(code)),
    ['L', null, 'L', null, 'P', 'S', 'S', 'P', 'R', null, 'R', null, null],
  );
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

void test('a second fresh press within 33 ms pairs after release and losing focus frees every key', () => {
  const hands = new PracticeFingers();
  assert.equal(hands.down(4, 'P', 0)?.held, undefined);
  assert.equal(hands.down(4, 'P', 1), null);
  hands.up(4);
  assert.equal(hands.down(5, 'S', 33)?.held, 'P');
  hands.up(5);
  assert.equal(hands.down(4, 'P', 66.01)?.held, undefined);
  hands.clear();
  assert.equal(hands.down(4, 'P', 70)?.held, undefined);
});

void test('a held mistake and its later cancellation cannot steal either half of a fresh pair', () => {
  const hands = new PracticeFingers();
  hands.down(1, 'L', 10);
  assert.equal(hands.down(2, 'R', 20)?.held, 'L');
  hands.restart(2, 'R', 20);
  assert.equal(hands.down(1, 'L', 21), null);
  assert.equal(hands.cancel(1), false);
  hands.up(2);
  assert.equal(hands.down(3, 'P', 20 + CHORD_MS)?.held, 'R');
  assert.equal(hands.cancel(3), true);
  assert.equal(hands.down(1, 'S', 54)?.held, undefined);
});

void test('each tap resets 350 ms and a late tap inside the same simulation tick still misses', () => {
  for (const gap of [350, 350.01]) {
    const hands = new PracticeFingers();
    const tap = (key: FootPress['key'], ms: number) => {
      const hit = hands.down(key, key, ms) ?? assert.fail('Repeated contact');
      hands.up(key);
      return hit;
    };
    const one = practicePress(first, idle, tap('L', 1));
    const two = practicePress(first, one, tap('L', 351));
    const three = practicePress(first, two, tap('P', 351 + gap));
    assert.equal(
      'call' in three && three.call.kind,
      gap === 350 ? 'next' : 'late',
    );
    assert.equal('call' in three && three.call.index, gap === 350 ? 3 : 2);
  }
});

function chordTrial(key: 'LR' | 'RP' | 'SP') {
  const fig = FOOTWORK.find((piece) => piece.notes.some((n) => n.key === key));
  if (!fig) throw new Error('Missing chord ' + key);
  const strip = moveStrip(fig);
  const box = strip.find((cell) => cell.key === key);
  if (!box) throw new Error('Missing box');
  const keys = edges(fig);
  const last = keys[box.first + 1];
  const start = keys[box.first];
  if (!last || !start) throw new Error('Missing contact');
  let waiting: PracticeTurn = idle;
  for (const edge of keys.slice(0, box.first + 1))
    waiting = practicePress(fig, waiting, edge);
  return { fig, box, waiting, last, start };
}

void test('both actual taps appear in the same box and a missed partner stays on screen', () => {
  for (const pair of ['LR', 'RP', 'SP'] as const) {
    const { fig, box, waiting, last, start } = chordTrial(pair);
    const before = MOVE_CALLS[start.key].arrow;
    const after = MOVE_CALLS[last.key].arrow;
    assert.equal(pressedSigns(waiting, box.first, box.end), before);
    assert.match(
      practicePrompt(fig, waiting),
      new RegExp(MOVE_CALLS[last.key].name),
    );
    const expiry = advancePractice(fig, waiting, start.tick + CHORD_TICKS + 1);
    assert.match(practicePrompt(fig, expiry), /late/i);
    assert.equal(practicePress(fig, expiry, last), expiry);
    const miss = practicePress(fig, waiting, {
      key: last.key,
      tick: last.tick,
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
    practicePress(first, demo, { key: 'L', tick: 245 }).mode,
    'play',
  );
  assert.deepEqual(advancePractice(first, demo, 2400), idle);
});

void test('a wrong opening stays through another miss and a fresh HOOF counts as the first tap', () => {
  const wrong = practicePress(first, idle, { key: 'S', tick: 0 });
  assert.match(practicePrompt(first, wrong), /Box 1.*SPECIAL/);
  assert.equal(pressedSigns(wrong, 0, 1), '↑');
  assert.equal(earnedSide(first, wrong), null);
  assert.equal(practicePress(first, wrong, { key: 'R', tick: 15 }), wrong);
  const edge: FootPress = { key: 'L', tick: 19 };
  const fresh = practicePress(first, idle, edge);
  assert.deepEqual(practicePress(first, wrong, edge), fresh);
  const later = { ...edge, tick: 1024 };
  assert.deepEqual(
    practicePress(first, fresh, later),
    practicePress(first, idle, later),
  );
});

void test('all fifty moves restart straight from a win in either thumb order without carrying over the final SPECIAL', () => {
  for (const figure of FOOTWORK) {
    let round: PracticeTurn = idle;
    let start = 2000;
    for (const swapped of [false, true, false]) {
      const stamps = edges(figure, 150, swapped, start);
      const last = stamps.at(-1);
      if (!last) throw new Error('Missing SPECIAL');
      for (const edge of stamps) round = practicePress(figure, round, edge);
      round = advancePractice(figure, round, last.tick + CHORD_TICKS + 1);
      assert.equal(earnedSide(figure, round), figure.side);
      assert.equal('tape' in round && round.tape.length, figure.count);
      assert.equal('tape' in round && round.tape[0]?.tick, stamps[0]?.tick);
      assert.equal(
        practicePress(figure, round, { key: 'S', tick: last.tick + 10 }),
        round,
      );
      start += 2000;
    }
  }
});

void test('a final SPECIAL waits for its partner even after release and a paired POWER prevents the performance', () => {
  const tape = edges(first);
  const last = tape.at(-1);
  if (!last) throw new Error('Missing final SPECIAL');
  let trial: PracticeTurn = idle;
  for (const edge of tape) trial = practicePress(first, trial, edge);
  assert.equal(earnedSide(first, trial), null);
  const early = advancePractice(first, trial, last.tick + CHORD_TICKS - 1);
  assert.equal(earnedSide(first, early), null);
  const rejected = practicePress(first, early, {
    key: 'P',
    held: 'S',
    tick: last.tick + CHORD_TICKS,
  });
  assert.equal(earnedSide(first, rejected), null);
  assert.match(practicePrompt(first, rejected), /SPECIAL alone/);
  assert.equal(pressedSigns(rejected, 3, 4), '↑↓');
  const won = advancePractice(first, trial, last.tick + CHORD_TICKS);
  assert.equal(earnedSide(first, won), first.side);
  for (const gap of [1, CHORD_TICKS + 1]) {
    const edge: FootPress = { key: 'L', tick: last.tick + gap };
    assert.deepEqual(
      practicePress(first, trial, edge),
      practicePress(first, idle, edge),
    );
  }
});

void test('each practice move survives a first touch between 30 Hz frames without intermediate paints', () => {
  for (const figure of FOOTWORK) {
    for (let phase = 0; phase < 8; phase++) {
      const taps = edges(
        figure,
        350,
        phase % 2 === 0,
        2000 + (phase * 1000) / 240,
      );
      assert.equal(matchLive(figure, taps), 1);
    }
  }
});

void test('a new HOOF interrupts the show and keeps its own kick alive through the previous act cleanup', async (t) => {
  const { host, audio, platform, render, requests } = await practiceFixture(t);
  const room = new PracticeRoom(host, audio, null);
  await room.open(1);
  room.place({ x: 0, y: 0, width: 320, height: 230 });
  const files = requests.length;
  const clean = room.perform(first.code, first.side, () =>
    assert.fail('old show finished'),
  );
  room.press('L');
  clean?.();
  const drawn = render.draws;
  assert.equal(platform.frames.listening, 1);
  platform.frame(32);
  assert.equal(render.draws, drawn + 1);
  assert.equal(requests.length, files);
  room.dispose();
  assert.equal(platform.frames.listening, 0);
});
