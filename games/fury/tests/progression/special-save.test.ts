import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { decodeSave, encodeSave } from '../../../../packages/core/src/index';
import {
  defaultFurySave,
  FURY_SAVE,
  FURY_SAVE_KEY,
  parseFurySave,
} from '../../src/save/save';
import { marchingSheep, playButtons } from '../combat/entrants';
import { SPECIAL_TICKS } from '../../src/sim/combat/special';
import { checkpointOf } from '../../src/sim/fresh';
import {
  nextSpecial,
  redeemSpecial,
  specialCharge,
} from '../../src/sim/combat/charge';
import { createFury } from '../../src/sim/sim';
import type { Checkpoint } from '../../src/sim/types/types';
import { recordFury, specialBot } from '../support/fury-bot';

const frozen: { checkpoints: Checkpoint[] } = JSON.parse(
  readFileSync(
    new URL('../fixtures/fury-checkpoints.json', import.meta.url),
    'utf8',
  ),
);

void test('version one checkpoints keep their winnings and start with earned kicks unspent', () => {
  const original = frozen.checkpoints[0];
  if (!original) throw new Error('missing original checkpoint');
  const data = { best: 449450, runs: 3, tutorialDone: true, run: original };
  const text = JSON.stringify({ version: 1, data });
  const decoded = decodeSave(FURY_SAVE, (key) =>
    key === FURY_SAVE.key ? text : null,
  );
  assert.equal(decoded.from, 'migrated');
  assert.equal(decoded.value.best, 449450);
  assert.equal(decoded.value.runs, 3);
  assert.deepEqual(decoded.value.run, {
    ...original,
    tally: { ...original.tally, drawnSpecial: 'quake' },
  });
  const s = createFury({ seed: 11, resume: decoded.value.run });
  assert.equal(s.tally.hits, 173);
  assert.equal(specialCharge(s), 20);
  assert.equal(nextSpecial(s), 'quake');
  const bare = decodeSave(FURY_SAVE, (key) =>
    key === FURY_SAVE_KEY ? JSON.stringify(data) : null,
  );
  assert.equal(bare.from, 'legacy');
  assert.deepEqual(bare.value, decoded.value);
  const current = encodeSave(FURY_SAVE, decoded.value);
  assert.equal(JSON.parse(current).version, 14);
  assert.equal(decodeSave(FURY_SAVE, () => current).from, 'current');
});

void test('a carried special keeps the move through save and death but loses its charge only on death', () => {
  const { state } = recordFury({ seed: 777 }, specialBot, (s) => s.stop === 2);
  const start = state.checkpoint;
  assert.ok((start.tally.lastSpecial?.uses ?? 0) > 0);
  const text = encodeSave(FURY_SAVE, { ...defaultFurySave(), run: start });
  const save = decodeSave(FURY_SAVE, () => text);
  assert.equal(save.from, 'current');
  assert.deepEqual(save.value.run, start);
  const expected = specialCharge(state);
  assert.equal(expected, 2);
  assert.deepEqual(start.tally.lastSpecial, { atHit: 23, uses: 1 });
  const move = nextSpecial(state);
  const resume = createFury({ seed: 777, resume: save.value.run });
  assert.equal(specialCharge(resume), expected);
  assert.equal(nextSpecial(resume), move);
  const again = recordFury(
    { seed: 777, resume: save.value.run },
    () => {},
    (s) => s.phase === 'dead',
  );
  assert.equal(again.state.checkpoint.tries, 1);
  const retry = createFury({ seed: 777, resume: again.state.checkpoint });
  assert.equal(specialCharge(retry), 0);
  assert.equal(retry.tally.forfeitedAt, 25);
  assert.deepEqual(retry.tally.lastSpecial, start.tally.lastSpecial);
  assert.equal(nextSpecial(retry), move);
});

void test('an impossible special receipt cannot lock the next move or erase other progress', () => {
  for (const lastSpecial of [
    { atHit: 11, uses: 1 },
    { atHit: 7, uses: 2 },
    { atHit: 10, uses: -1 },
    'forged',
  ]) {
    const run = { stop: 7, tally: { hits: 10, lastSpecial } };
    const restored = parseFurySave(JSON.stringify({ run })).run;
    assert.equal(restored?.stop, 7);
    assert.equal(restored?.tally.hits, 10);
    assert.equal(restored?.tally.lastSpecial, undefined);
  }
});

void test('new careers draw all three starter moves and repeated paid attacks never cycle in a fixed order', () => {
  const opening = new Set<string>();
  const rolls = new Set<string>();
  for (let seed = 1; seed <= 64; seed++) {
    const s = createFury({ seed });
    opening.add(nextSpecial(s));
    const moves = Array.from({ length: 27 }, (_, i) => nextSpecial(s, i));
    assert.ok(
      moves
        .slice(0, 3)
        .every((id) => id === 'quake' || id === 'dung' || id === 'copter'),
    );
    assert.equal(moves[3], 'trojan');
    assert.equal(moves[5], 'napalm');
    assert.equal(moves[8], 'bovine');
    assert.equal(moves[12], 'runaway');
    assert.equal(moves[17], 'gavel');
    assert.equal(moves[23], 'cluck');
    rolls.add(moves.join(' '));
    for (let i = 0; i < moves.length; i++) {
      const id = nextSpecial(s);
      assert.equal(id, moves[i]);
      assert.notEqual(id, moves[i - 1]);
      s.tally.hits += 20;
      assert.equal(redeemSpecial(s, s.tally.hits), true);
      assert.equal(redeemSpecial(s, s.tally.hits), false);
    }
  }
  assert.deepEqual([...opening].sort(), ['copter', 'dung', 'quake']);
  assert.equal(rolls.size, 64);
});

void test('a version six bank retains Assquake through migration then follows the same random draws after reload', () => {
  const raw = readFileSync(
    new URL('../fixtures/fury-save-v6.json', import.meta.url),
    'utf8',
  );
  const saved = decodeSave(FURY_SAVE, () => raw);
  assert.equal(saved.from, 'migrated');
  const resume = saved.value.run;
  if (!resume) assert.fail('missing version six run');
  const s = createFury({ seed: resume.seed, resume });
  assert.equal(nextSpecial(s), 'quake');
  assert.equal(specialCharge(s), 20);
  assert.equal(s.meter.rage, 0.6794999999999998);
  const before = nextSpecial(s, 1);
  assert.equal(redeemSpecial(s, s.tally.hits), true);
  assert.equal(nextSpecial(s), before);
  assert.notEqual(before, 'quake');
  const text = encodeSave(FURY_SAVE, { ...saved.value, run: checkpointOf(s) });
  const restored = decodeSave(FURY_SAVE, () => text);
  const again = createFury({ seed: resume.seed, resume: restored.value.run });
  for (let i = 0; i < 60; i++)
    assert.equal(nextSpecial(again, i), nextSpecial(s, i));
});

void test('a forged draw cannot unlock late moves on the Farm or stand in for the level twenty laser', () => {
  for (const drawnSpecial of [
    'cluck',
    'orbital',
    'gavel',
    'bogus',
    ['quake'],
  ]) {
    const run = { stop: 0, tally: { hits: 4, drawnSpecial } };
    const loaded = parseFurySave(JSON.stringify({ run })).run;
    assert.equal(loaded?.tally.drawnSpecial, undefined);
    assert.equal(loaded?.tally.hits, 4);
  }
  const run = {
    stop: 19,
    tally: { hits: 5, orbitalAt: 0, drawnSpecial: 'dung' },
  };
  const resume = parseFurySave(JSON.stringify({ run })).run;
  assert.equal(resume?.tally.drawnSpecial, undefined);
  assert.equal(nextSpecial(createFury({ seed: 11, resume })), 'orbital');
});

void test('a version nine bank keeps one full tooth through reload and spends its extra quarters only once', () => {
  const text = readFileSync(
    new URL('../fixtures/fury-save-v9.json', import.meta.url),
    'utf8',
  );
  const migrated = decodeSave(FURY_SAVE, () => text);
  assert.equal(migrated.from, 'migrated');
  const copy = encodeSave(FURY_SAVE, migrated.value);
  const saved = decodeSave(FURY_SAVE, () => copy);
  assert.equal(saved.from, 'current');
  const resume = saved.value.run;
  if (!resume) assert.fail('missing version nine run');
  const s = createFury({ seed: resume.seed, resume });
  assert.equal(s.tally.hits, 12);
  assert.deepEqual(s.tally.lastSpecial, { atHit: 11, uses: 2 });
  assert.equal(specialCharge(s), 4);
  assert.equal(nextSpecial(s), 'dung');
  s.phase = 'wave';
  marchingSheep(s, 6, 1);
  s.tally.hits += 15;
  playButtons(s, 'S');
  assert.equal(specialCharge(s), 19);
  assert.equal(s.meter.special, undefined);
  marchingSheep(s, s.time, -1);
  marchingSheep(s, s.time, 1);
  playButtons(s, 'L', 'S', 'R');
  marchingSheep(s, s.time, 1);
  playButtons(s);
  assert.deepEqual(s.tally.lastSpecial, { atHit: 28, uses: 3 });
  assert.equal(specialCharge(s), 1);
  const again = checkpointOf(s);
  const banked = encodeSave(FURY_SAVE, { ...saved.value, run: again });
  const restored = decodeSave(FURY_SAVE, () => banked).value;
  assert.deepEqual(restored.run, again);
  assert.equal(
    specialCharge(createFury({ seed: resume.seed, resume: restored.run })),
    1,
  );
});

void test('a version nine charge preserves all five teeth without inventing hits or paying out the surplus', () => {
  for (const spent of [0, 5, 10]) {
    for (let kicks = 0; kicks <= 12; kicks++) {
      const lastSpecial = spent ? { atHit: spent, uses: spent / 5 } : undefined;
      const hits = spent + kicks;
      const run = { stop: 4, tally: { hits, lastSpecial } };
      const text = JSON.stringify({ version: 9, data: { run } });
      const save = decodeSave(FURY_SAVE, () => text);
      const s = createFury({ seed: 1, resume: save.value.run });
      assert.equal(s.tally.hits, hits);
      assert.deepEqual(s.tally.lastSpecial, lastSpecial);
      assert.equal(specialCharge(s), Math.min(20, kicks * 4));
    }
  }
});

void test('the last second of a migrated Dung Fu spends its five old kicks on a block or restores every tooth on a miss', () => {
  for (const block of [false, true]) {
    const tally = {
      hits: 10,
      lastSpecial: { atHit: 5, uses: 1 },
      drawnSpecial: 'dung',
    };
    const raw = JSON.stringify({
      version: 9,
      data: { run: { stop: 3, seed: 11, tally } },
    });
    const saved = decodeSave(FURY_SAVE, () => raw).value;
    const s = createFury({ seed: 11, resume: saved.run });
    s.phase = 'wave';
    marchingSheep(s, 10, -1);
    assert.equal(specialCharge(s), 20);
    playButtons(s, 'S', 'S');
    assert.equal(specialCharge(s), 0);
    const end = SPECIAL_TICKS.dung + 1;
    for (let i = 1; i < end; i++) playButtons(s);
    assert.equal(s.meter.guard?.atHit, 10);
    if (block) marchingSheep(s, s.time - 0.26, 1);
    for (let i = 0; i < 120; i++) playButtons(s);
    assert.equal(s.tally.hurts, 0);
    assert.equal(s.tally.hits, 10);
    const resume = checkpointOf(s);
    const copy = encodeSave(FURY_SAVE, { ...saved, run: resume });
    const again = createFury({
      seed: 11,
      resume: decodeSave(FURY_SAVE, () => copy).value.run,
    });
    assert.equal(specialCharge(again), block ? 0 : 20);
    assert.deepEqual(
      again.tally.lastSpecial,
      block ? { atHit: 10, uses: 2 } : tally.lastSpecial,
    );
    assert.equal(again.tally.carriedKicks, block ? undefined : 15);
  }
});
