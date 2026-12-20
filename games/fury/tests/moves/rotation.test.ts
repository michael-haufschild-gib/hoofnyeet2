import assert from 'node:assert/strict';
import test from 'node:test';
import { TITLE_TRACK, trackBeat } from '../../src/sim/chart/music';
import { FOOTWORK, type FootFigure } from '../../src/sim/footwork';
import {
  advancePractice,
  earnedSide,
  finishPractice,
  MOVE_CALLS,
  moveStrip,
  moveTargets,
  PracticeFingers,
  practicePress,
  practicePrompt,
  practiceTick,
  type PracticeTurn,
} from '../../src/ui/moves/rehearsal';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';
import { crowdSpan } from '../../src/sim/types/footwork';
import { afterglowTicks } from '../../src/sim/combat/special';
import { STEP } from '../../src/sim/tuning';
import { furySim } from '../../src/sim/def';
import { coverGuide, freshRetryTip } from '../../src/ui/moves/cover';
import { practiceStep } from '../../src/ui/moves/rotation';

function take(figure: FootFigure, delay = 1, slow = false) {
  const hands = new PracticeFingers();
  const beat = trackBeat(TITLE_TRACK, 1) * (slow ? 2 : 1);
  let turn: PracticeTurn = { mode: 'ready' };
  for (const { key, slot } of figure.notes) {
    const pads = [...MOVE_CALLS[key].pads].reverse();
    const frame = Math.round(slot * beat * 15);
    for (const [part, pad] of pads.entries()) {
      const ms = (frame + part * delay) * (1000 / 30);
      turn = advancePractice(figure, turn, practiceTick(ms), beat);
      const edge = hands.down(pad, pad, ms, beat) ?? assert.fail('Held pad');
      turn = practicePress(figure, turn, edge);
    }
    for (const pad of pads) if (hands.up(pad)) turn = finishPractice(turn);
  }
  return turn;
}

void test('the practice set loops from the two doubles through a rest, a pair, lift and repeat and a pair before a rest', () => {
  let at = 0;
  const taught: string[] = [];
  for (const number of [1, 2, 7, 4, 3, 9]) {
    const figure = FOOTWORK[at] ?? assert.fail('Missing move');
    const step =
      practiceStep(figure, FOOTWORK.length) ?? assert.fail('Missing lesson');
    assert.equal(at + 1, number);
    taught.push(
      moveStrip(figure)
        .map(({ key }) => key)
        .join(' '),
    );
    const quick = take(figure);
    assert.equal(earnedSide(figure, quick), figure.side);
    assert.equal(
      practicePrompt(figure, quick),
      'Nailed it! Same rhythm, any song.',
    );
    assert.equal(earnedSide(figure, take(figure, 1, true)), figure.side);
    at = step.next;
  }
  assert.equal(at, 0);
  assert.deepEqual(taught, [
    'L L P S',
    'R R P S',
    'L R R L - P R S',
    'L L P R - LR P S',
    'L L P R P R SP S',
    'R L P LR - P L S',
  ]);
  assert.equal(
    FOOTWORK.filter((move) => practiceStep(move, FOOTWORK.length)).length,
    6,
  );
});

void test('the short path describes both left attacks and the rest on box five even if opened from All 50', () => {
  const [first, second] = FOOTWORK;
  if (!first || !second) assert.fail('Missing starters');
  assert.deepEqual(
    [first, second].map((figure) => moveTargets(figure).label),
    ['Up to 3 left', 'Up to 3 left'],
  );
  const egg = FOOTWORK[6] ?? assert.fail('Missing Eggsecution');
  const guide = practiceStep(egg, FOOTWORK.length);
  assert.match(guide?.cue ?? '', /Rest on 5.*POWER on 6/);
  assert.equal(guide?.name, 'Hung Jury');
});

void test('a 30 Hz pair separated by three draws keeps the missing partner on the slip until the next take', () => {
  for (const number of [4, 3, 9]) {
    const figure = FOOTWORK[number - 1] ?? assert.fail('Missing move');
    const miss = take(figure, 3);
    assert.equal(earnedSide(figure, miss), null);
    assert.match(practicePrompt(figure, miss), /too late.*together/);
    assert.equal(earnedSide(figure, take(figure)), figure.side);
  }
});

void test('the paused book opens after the last paid act, skipping repeats and resting moves without moving the lesson', () => {
  const s = chargedWave();
  s.tally.recent = ['LLRR.LL', 'LRXRR.RX'];
  s.meter.resting = [{ code: 'LLRR.RR', ticks: 601 }];
  s.stop = 39;
  const beforeRotation = coverGuide(s);
  assert.equal(
    beforeRotation?.rows.some((row) => row.kind === 'fresh'),
    false,
  );
  assert.equal(beforeRotation?.rows[1]?.label, 'Rest 6s in battle');
  s.stop = 196;
  const before = structuredClone(s);
  const guide = coverGuide(s) ?? assert.fail('Missing crowd tip');
  assert.equal(guide.at, 2);
  assert.equal(
    guide.tip,
    'Fan eats half a heavy hit. Try Fresh #03 within 3 moves.',
  );
  assert.deepEqual(
    guide.rows.slice(0, 3).map((row) => row.label),
    ['Ready · usual cover', 'Rest 6s in battle', 'Fresh · +1.4s cover'],
  );
  assert.equal(guide.rows[49]?.label, 'Ready · usual cover');
  const first = FOOTWORK[0] ?? assert.fail('Missing starter');
  assert.equal(practiceStep(first, FOOTWORK.length)?.next, 1);
  assert.deepEqual(s, before);
});

void test('freshness uses the last paid entries including duplicates, and one remaining tick still rests', () => {
  const s = chargedWave();
  s.stop = 103;
  const span = crowdSpan(s.stop, s.seed);
  s.tally.recent = ['LLRR.LL'];
  for (let i = 0; i < span; i++) s.tally.recent.push('LRXRR.RX');
  assert.equal(coverGuide(s)?.at, 0);
  s.meter.resting = [{ code: 'LLRR.LL', ticks: 1 }];
  const tipped = coverGuide(s);
  assert.equal(tipped?.at, 1);
  assert.equal(tipped?.rows[0]?.label, 'Rest 1s in battle');
  playButtons(s);
  assert.equal(coverGuide(s)?.at, 0);
  s.tally.recent[1] = 'LLRR.LL';
  assert.equal(coverGuide(s)?.rows[0]?.kind, 'ready');
  assert.equal(coverGuide(s)?.at, 1);
});

void test('a late paused prediction agrees with the actual guard after a two-thumb opener lands', () => {
  const s = chargedWave();
  s.stop = 103;
  s.grid.beat = 1 / 3;
  marchingSheep(s, 30, 1);
  const tip = coverGuide(s);
  assert.equal(tip?.rows[0]?.label, 'Fresh · +1s cover');
  for (const key of ['L', 'L', 'P'] as const) {
    playButtons(s, key);
    for (let i = 1; i < 20; i++) playButtons(s);
  }
  marchingSheep(s, s.time + 0.7, -1);
  playButtons(s, 'S');
  for (let i = 0; i < 200; i++) playButtons(s);
  assert.deepEqual(s.tally.recent, ['LLRR.LL']);
  assert.equal(afterglowTicks(s) * STEP, 1);
  const view = coverGuide(s);
  assert.equal(view?.at, 1);
  assert.equal(view?.rows[0]?.kind, 'rest');
  assert.equal(view?.rows[1]?.label, 'Fresh · +2s cover');
});

void test('a new crowd counts the next paid POWER for its fan and retires the tip once the horse is hurt', () => {
  const s = chargedWave();
  s.stop = 99;
  const code = 'LLRR.LL';
  s.tally.recent = [code];
  const base = 'Fresh #02 in Moves. Repeats give less cover.';
  assert.equal(coverGuide(s)?.tip, base);
  s.stop = 100;
  assert.equal(
    coverGuide(s)?.tip,
    'Fan eats half a heavy hit. Try Fresh #02 within 3 moves.',
  );
  s.tally.recent.push(code, code);
  assert.equal(
    coverGuide(s)?.tip,
    'Fan eats half a heavy hit. Try Fresh #02 next.',
  );
  s.tally.recent.push(code);
  assert.equal(
    coverGuide(s)?.tip,
    'Fresh #02 in Moves earns a fan to halve a heavy hit.',
  );
  s.pony.hearts = 2;
  assert.equal(coverGuide(s)?.tip, base);
  s.pony.maxHearts = 2;
  assert.equal(coverGuide(s)?.tip, base);
});

function repeatLoss(stop = 40, tries = 1) {
  const seed = 11;
  const resume = furySim.create({ seed }, []).checkpoint;
  resume.stop = stop;
  resume.tries = tries;
  resume.tally.deaths = tries;
  resume.tally.recent = ['LLRR.LL'];
  resume.resting = [{ code: 'LLRR.RR', ticks: 1 }];
  const s = furySim.create({ seed, resume }, []);
  for (let t = 1; t <= 1200 && s.phase !== 'dead'; t++) {
    if (t === 88 || t === 110) playButtons(s, 'L');
    else if (t === 133) playButtons(s, 'P');
    else if (t === 155) playButtons(s, 'S');
    else playButtons(s);
  }
  assert.equal(s.phase, 'dead');
  assert.deepEqual(s.tally.recent, ['LLRR.LL', 'LLRR.LL']);
  return s;
}

void test('a second level 41 loss to a paid repeat names the Fresh page and opening cover throughout Again', () => {
  const s = repeatLoss();
  assert.equal(s.checkpoint.tries, 2);
  assert.equal(coverGuide(s)?.at, 1);
  const before = structuredClone(s);
  assert.equal(
    freshRetryTip(s),
    'Thumbs on strike? Pause → Moves before GO. Fresh #03 adds 1.4s cover.',
  );
  assert.deepEqual(s, before);
  const again = furySim.create(
    { seed: s.seed, resume: s.checkpoint, retry: 'death' },
    [],
  );
  assert.equal(again.goTick, 426);
  for (const tick of [0, 66, 186, 306, 425]) {
    while (again.step < tick) playButtons(again, 'P');
    const guide = coverGuide(again);
    assert.equal(guide?.at, 2);
    assert.equal(guide?.rows[2]?.label, 'Fresh · +1.4s cover');
  }
});

void test('the coroner keeps the usual note before crowd rotation, on a first loss or without a repeated paid act', () => {
  assert.equal(freshRetryTip(repeatLoss(39)), undefined);
  assert.equal(freshRetryTip(repeatLoss(40, 0)), undefined);
  const s = repeatLoss();
  s.tally.recent = ['LLRR.LL', 'LLRR.LLR'];
  s.meter.scored = ['LLRR.LLR'];
  assert.equal(freshRetryTip(s), undefined);
  delete s.meter.scored;
  s.tally.recent = s.checkpoint.tally.recent;
  assert.equal(freshRetryTip(s), undefined);
});

void test('the retry note prices a fresh opener independently of the lost bill and never redirects a paid pick to another page', () => {
  const s = repeatLoss(119);
  s.tally.recent?.push('LLRR.LRL');
  s.meter.scored = ['LLRR.LL', 'LLRR.LRL'];
  assert.equal(coverGuide(s)?.rows[2]?.label, 'Fresh · +2.4s cover');
  assert.match(freshRetryTip(s) ?? '', /Fresh #03 adds 1\.4s cover\./);
  s.tally.recent?.push('LLRR.LLR');
  assert.equal(freshRetryTip(s), undefined);
});
