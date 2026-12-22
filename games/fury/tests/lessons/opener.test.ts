import assert from 'node:assert/strict';
import test from 'node:test';
import { afterglowTicks } from '../../src/sim/combat/special';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import { awardWindow } from '../../src/sim/types/lessons';
import { coverGuide } from '../../src/ui/moves/cover';
import { playButtons } from '../combat/entrants';
import { waitForSlot } from './player';
import { GADGETS, PERK_IDS } from '../../src/sim/types/perk-ids';
import { perfectBot, recordFury } from '../support/fury-bot';

/** A sold-out stop with no new ticket. Paying #01 after #02 makes Boot of Justice the next Fresh move. */
function playedOutShop() {
  const seed = 11;
  const perks = [...PERK_IDS, ...GADGETS, ...GADGETS];
  const run = createFury({ seed, perks }).checkpoint;
  run.stop = 55;
  run.tally.recent = ['LLRR.RR'];
  const plan = recordFury(
    { seed, resume: run },
    (s, act) => {
      const tick = s.step + 1;
      if (tick === 88 || tick === 110) act('L');
      else if (tick === 133) act('P');
      else if (tick === 155) act('S');
      else if (tick > 155) perfectBot(s, act);
    },
    (s) => s.phase === 'clear',
    9000,
  );
  return { run, plan };
}

void test('a sold-out verdict quotes the next fight’s Fresh opener through travel and pays that exact guard after a real hit', () => {
  const { plan } = playedOutShop();
  const s = plan.state;
  waitForSlot(s, plan.end + 149);
  assert.equal(awardWindow(s), false);
  playButtons(s);
  assert.equal(awardWindow(s), true);
  assert.equal(s.phase, 'clear');
  assert.deepEqual(s.meter.scored, ['LLRR.LL']);
  const before = structuredClone(s);
  const checkPrice = () => {
    const page = coverGuide(s);
    assert.equal(page?.at, 2);
    assert.equal(page?.rows[2]?.label, 'Fresh · +1.4s cover');
  };
  assert.equal(
    coverGuide(s)?.tip,
    'Level 57 · Open with Fresh #03 for +1.4s cover.',
  );
  checkPrice();
  assert.deepEqual(s, before);
  waitForSlot(s, s.step + 264);
  assert.equal(s.phase, 'travel');
  checkPrice();
  waitForSlot(s, s.step + 216);
  assert.equal(s.stop, 56);
  checkPrice();
  const start = s.step;
  for (const [tick, key] of [
    [72, 'L'],
    [95, 'L'],
    [117, 'P'],
    [140, 'R'],
    [162, 'P'],
    [185, 'R'],
    [207, 'sDown'],
    [210, { key: 'P', held: 'S' }],
    [214, 'sUp'],
    [233, 'sDown'],
    [237, 'sUp'],
  ] as const) {
    waitForSlot(s, start + tick - 1);
    playButtons(s, key);
  }
  waitForSlot(s, start + 704);
  assert.deepEqual(s.meter.scored, ['LLRR.LLR']);
  assert.equal(s.meter.guard?.untilTick, start + 537);
  assert.equal(afterglowTicks(s), 168);
  playButtons(s);
  assert.equal(s.meter.guard, undefined);
});

void test('a verdict at tick 3742 reveals the award after exactly 150 ticks despite fractional seconds', () => {
  const visible = (age: number) =>
    awardWindow({
      phase: 'clear',
      since: 3742 * STEP,
      time: (3742 + age) * STEP,
    });
  assert.deepEqual(
    [visible(149), visible(150), visible(151)],
    [false, true, true],
  );
});

void test('the first wider crowd already skips a just-paid move and a one-tick rest in the won fight and shop', () => {
  const s = createFury({ seed: 11 });
  s.stop = 41;
  s.phase = 'boss';
  s.tally.recent = ['LLRR.RR', 'LLRR.LL'];
  s.meter.scored = ['LLRR.LL'];
  s.meter.resting = [{ code: 'LLRR.LLR', ticks: 1 }];
  assert.equal(coverGuide(s)?.at, 1);
  for (const phase of ['clear', 'pick', 'travel'] as const) {
    s.phase = phase;
    const guide = coverGuide(s);
    assert.equal(guide?.at, 3);
    assert.equal(guide?.rows[2]?.label, 'Rest 1s in battle');
    assert.equal(guide?.tip, 'Level 43 · Open with Fresh #04 for +1.4s cover.');
  }
});

void test('a verdict with six recent and two resting keeps the unissued ninth page out of Moves and offers no Fresh opener', () => {
  const s = createFury({ seed: 11 });
  s.stop = 54;
  s.phase = 'clear';
  s.tally.recent = [
    'LLRR.LLR',
    'LLRR.LRL',
    'LLRR.RX',
    'LRRL.LL',
    'LRRL.RR',
    'LRRL.LLR',
  ];
  s.meter.resting = [
    { code: 'LLRR.LL', ticks: 1 },
    { code: 'LLRR.RR', ticks: 61 },
  ];
  const book = coverGuide(s);
  assert.equal(book?.rows.length, 8);
  assert.equal(
    book?.rows.some((row) => row.kind === 'fresh'),
    false,
  );
  assert.equal(book?.rows[book.at]?.kind, 'ready');
});

void test('level 34 opens the next usable page on Again and freezes both starter rests until combat', () => {
  const seed = 90317;
  const run = createFury({ seed }).checkpoint;
  run.stop = 33;
  run.resting = [
    { code: 'LLRR.LL', ticks: 520 },
    { code: 'LLRR.RR', ticks: 1240 },
  ];
  const first = createFury({ seed, resume: run });
  waitForSlot(first, 1200);
  assert.equal(first.phase, 'dead');
  const s = createFury({ seed, resume: first.checkpoint, retry: 'death' });
  for (const tick of [0, 306, 425]) {
    waitForSlot(s, tick);
    const guide = coverGuide(s);
    assert.equal(s.phase, 'intro');
    assert.equal(guide?.at, 2);
    assert.equal(guide?.tip, '#03 is ready. Rest counts down in battle.');
    assert.deepEqual(
      guide?.rows.slice(0, 3).map((n) => n.label),
      ['Rest 5s in battle', 'Rest 11s in battle', 'Ready'],
    );
    assert.deepEqual(s.meter.resting, run.resting);
  }
  waitForSlot(s, 546);
  assert.equal(s.phase, 'wave');
  assert.equal(coverGuide(s)?.rows[0]?.label, 'Rest 4s in battle');
});

void test('the first POWER lesson never points to a locked move and a resting pair opens the first to recover', () => {
  const s = createFury({ seed: 11 });
  s.stop = 18;
  assert.equal(coverGuide(s), undefined);
  s.stop = 19;
  assert.equal(coverGuide(s), undefined);
  s.meter.resting = [{ code: 'LLRR.LL', ticks: 637 }];
  let guide = coverGuide(s);
  assert.equal(guide?.at, 0);
  assert.deepEqual(guide?.rows, [{ kind: 'rest', label: 'Rest 6s in battle' }]);
  s.stop = 23;
  s.meter.resting.unshift({ code: 'LLRR.RR', ticks: 1 });
  guide = coverGuide(s);
  assert.equal(guide?.at, 1);
  assert.equal(guide?.tip, '#02 returns in 1s of battle.');
  s.phase = 'demolition';
  assert.equal(coverGuide(s), undefined);
});
