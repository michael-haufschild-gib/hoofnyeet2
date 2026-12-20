import assert from 'node:assert/strict';
import test from 'node:test';
import { demolitionResult } from '../../src/sim/demolition';
import { bankFuryRun } from '../../src/progress';
import { defaultFurySave, parseFurySave } from '../../src/save/save';
import { applyFury } from '../../src/sim/def';
import { createFury } from '../../src/sim/sim';
import { bossBout } from '../combat/late-cast';
import { GADGETS, PERK_IDS } from '../../src/sim/types/perk-ids';
import {
  doubleThumbBot,
  playFury,
  standStill,
  stepOnce,
} from '../support/fury-bot';

const TOUR = [
  'trabant',
  'challenger',
  'orphanage',
  'box',
  'binder',
  'moon',
  'planet',
  'cabinet',
];

void test('each fifteenth boss win keeps both the chosen perk and the earned next checkpoint before a demolition starts', () => {
  for (const [index, target] of TOUR.entries()) {
    const level = 15 * (index + 1);
    const { s } = bossBout(level - 1, 11, 0, ['auditor']);
    const original = [...s.perks];
    const cast = s.enemies.map((e) => e.actor);
    const events = playFury(s, (now) => now.phase === 'travel', 45);
    assert.equal(s.phase, 'travel', target);
    assert.equal(s.tally.bosses, cast.length);
    assert.deepEqual(
      events.flatMap((e) => (e.type === 'phase' ? [e.phase] : [])),
      ['clear', 'pick'],
    );
    const daily = { day: '2026-12-20', score: 73000 };
    const before = { ...defaultFurySave(), daily, run: s.checkpoint };
    const won = bankFuryRun(before, s, false);
    assert.equal(won.run?.stop, level);
    assert.equal(s.perks.length, original.length + 1);
    assert.deepEqual(s.perks.slice(0, original.length), original);
    const arrivals = level === 15 ? [...s.perks, 'sheepish'] : s.perks;
    assert.deepEqual(won.run.perks, arrivals);
    assert.equal(bankFuryRun(won, s, false), won);
    assert.deepEqual(won.daily, daily);
    const marks = [];
    for (let t = 0; t < 216; t++) {
      for (const e of stepOnce(s)) if (e.type === 'phase') marks.push(e.phase);
    }
    assert.deepEqual(marks, ['travel', 'demolition']);
    assert.equal(s.demolition?.target, target);
    assert.equal(s.demolition?.lap, 0);
    assert.equal(s.stop, level);
    assert.deepEqual(s.checkpoint, won.run);
    const resume = parseFurySave(JSON.stringify(won)).run;
    const next = createFury({ seed: s.seed, resume });
    assert.equal(next.phase, 'demolition');
    assert.equal(next.stop, level);
    assert.deepEqual(next.perks, s.perks);
    assert.deepEqual(next.demolition, s.demolition);
  }
});

void test('an exhausted perk deck goes straight to the bonus and two-thumb autoplay completes the cabinet before level 121', () => {
  const perks = [...PERK_IDS, ...GADGETS, ...GADGETS];
  const s = createFury({ seed: 11, perks });
  s.phase = 'clear';
  s.stop = 119;
  const phases = [];
  const finishes = [];
  const presses: number[] = [];
  for (let i = 0; i < 3246; i++) {
    for (const event of stepOnce(s)) {
      if (event.type === 'phase') phases.push(event.phase);
      if (event.type === 'kick' && event.demolition?.reaction === 'finish')
        finishes.push([event.demolition.damage, s.demolition?.ticks]);
    }
    if (phases.at(-1) === 'intro') break;
    doubleThumbBot(s, (a) => {
      presses.push(s.step - s.levelStep + 1);
      applyFury(s, a);
    });
  }
  assert.deepEqual(phases, ['travel', 'demolition', 'intro']);
  assert.equal(s.step, 3246);
  assert.equal(presses.length, 112);
  assert.deepEqual(presses.slice(0, 4), [426, 426, 456, 456]);
  assert.deepEqual(finishes, [[176, 1651]]);
  assert.equal(s.stop, 120);
  assert.equal(s.tally.deaths, 0);
  assert.deepEqual(s.perks, perks);
});

void test('the first death on level 16 awards one retry without a second bonus or duplicate loot', () => {
  const { s } = bossBout(14);
  const before = { ...defaultFurySave(), run: s.checkpoint };
  playFury(s, (now) => now.phase === 'travel', 45);
  const banked = bankFuryRun(before, s, false);
  const entry = playFury(
    s,
    (now) => !!now.demolition && demolitionResult(now.demolition) === 'wrecked',
    60,
  );
  const smashed = bankFuryRun(banked, s, false);
  assert.equal(smashed.demolition?.[0]?.ticks, 1066);
  playFury(s, (now) => now.phase === 'intro', 60);
  assert.equal(
    entry.filter((e) => e.type === 'phase' && e.phase === 'demolition').length,
    1,
  );
  const death = standStill(s, 120);
  assert.equal(death.filter((e) => e.type === 'dead').length, 1);
  const lost = bankFuryRun(smashed, s, true);
  assert.equal(lost.run?.stop, 15);
  assert.equal(lost.run?.tries, 1);
  assert.deepEqual(lost.run?.perks, banked.run?.perks);
  assert.equal(lost.run?.tally.score, banked.run?.tally.score);
  const again = createFury({ seed: s.seed, resume: s.checkpoint });
  assert.equal(again.stop, 15);
  assert.equal(again.phase, 'intro');
  assert.equal(again.demolition, undefined);
  assert.deepEqual(again.checkpoint, lost.run);
});
