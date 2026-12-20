import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { decodeSave, encodeSave } from '../../../../packages/core/src/index';
import { FURY_SAVE, type FurySave, parseFurySave } from '../../src/save/save';
import { specialCharge, nextSpecial } from '../../src/sim/combat/charge';
import { createFury } from '../../src/sim/sim';

const v2 = readFileSync(
  new URL('../fixtures/fury-save-v2.json', import.meta.url),
  'utf8',
);

void test('a version two death keeps winnings and receipts, with no nuclear cooldown or unspent credit', () => {
  const original: { data: FurySave } = JSON.parse(v2);
  const restored = decodeSave(FURY_SAVE, () => v2);
  assert.equal(restored.from, 'migrated');
  const run = original.data.run;
  if (!run) assert.fail('missing version two run');
  assert.deepEqual(restored.value, {
    ...original.data,
    run: {
      ...run,
      tally: { ...run.tally, forfeitedAt: 173, drawnSpecial: 'dung' },
    },
  });
  const s = createFury({ seed: 11, resume: restored.value.run });
  assert.equal(s.stop, 8);
  assert.equal(specialCharge(s), 0);
  const arrived = JSON.stringify({
    version: 2,
    data: { ...original.data, run: { ...run, tries: 0 } },
  });
  const resume = decodeSave(FURY_SAVE, () => arrived).value.run;
  assert.equal(resume?.tally.carriedKicks, undefined);
  assert.equal(specialCharge(createFury({ seed: 11, resume })), 3);
  assert.equal(nextSpecial(s), 'dung');
  assert.equal(s.tally.lastDetonationStop, undefined);
  assert.equal(JSON.parse(encodeSave(FURY_SAVE, restored.value)).version, 18);
});

void test('a valid nuclear receipt survives saving and Again but cannot be smuggled through an older schema', () => {
  const save = decodeSave(FURY_SAVE, () => v2).value;
  if (!save.run) throw new Error('missing run');
  save.run.tally.lastDetonationStop = 7;
  const current = encodeSave(FURY_SAVE, save);
  const restored = decodeSave(FURY_SAVE, () => current);
  assert.equal(restored.from, 'current');
  assert.deepEqual(restored.value, save);
  const s = createFury({ seed: 11, resume: restored.value.run });
  const again = createFury({ seed: 11, resume: s.checkpoint });
  assert.equal(again.tally.lastDetonationStop, 7);
  for (const version of [1, 2]) {
    const raw = JSON.stringify({ version, data: save });
    const old = decodeSave(FURY_SAVE, () => raw);
    assert.equal(old.value.run?.tally.lastDetonationStop, undefined);
    assert.equal(
      old.value.run?.tally.lastSpecial?.uses,
      version === 1 ? undefined : 31,
    );
  }
});

void test('a future, negative or fractional nuclear receipt cannot suppress a burst after loading', () => {
  for (const lastDetonationStop of [8, 9, -1, 5.5, '6', null]) {
    const run = { stop: 8, tally: { hits: 20, lastDetonationStop } };
    const restored = parseFurySave(JSON.stringify({ run }));
    assert.equal(restored.run?.tally.hits, 20);
    assert.equal(restored.run?.tally.lastDetonationStop, undefined);
  }
});
