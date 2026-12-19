import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { decodeSave, encodeSave } from '../../../../packages/core/src/index';
import { FURY_SAVE, type FurySave } from '../../src/save/save';
import { nextSpecial, specialCharge } from '../../src/sim/combat/charge';
import { createFury } from '../../src/sim/sim';
import { recordFury } from '../support/fury-bot';

const raw = readFileSync(
  new URL('../fixtures/fury-save-v3.json', import.meta.url),
  'utf8',
);

void test('a v3 level 20 save keeps its full Assquake and 99 receipts through a rewrite and Again', () => {
  const loaded = decodeSave(FURY_SAVE, () => raw);
  assert.equal(loaded.from, 'migrated');
  const saved = encodeSave(FURY_SAVE, loaded.value);
  const current = decodeSave(FURY_SAVE, () => saved);
  assert.equal(current.from, 'current');
  assert.deepEqual(current.value, loaded.value);
  const resume = current.value.run;
  assert.ok(resume?.stop === 19);
  assert.equal(resume.tally.pastOrbitals, undefined);
  assert.equal(resume.tally.lastDetonationStop, 11);
  const options = { seed: 1014, resume };
  const first = createFury(options);
  const again = recordFury(
    options,
    () => {},
    (s) => s.phase === 'dead',
  );
  assert.equal(again.state.checkpoint.tries, 1);
  const retry = createFury({ seed: 1014, resume: again.state.checkpoint });
  for (const s of [first, retry]) {
    assert.deepEqual(s.tally.lastSpecial, { uses: 99, atHit: 574 });
    assert.equal(specialCharge(s), 20);
    assert.equal(nextSpecial(s), 'quake');
    assert.equal(nextSpecial(s, 1), 'orbital');
    assert.notEqual(nextSpecial(s, 2), 'orbital');
    for (let i = 2; i < 100; i++)
      assert.equal(nextSpecial(s, i), nextSpecial(first, i));
  }
});

void test('v3 saves keep full and partial banks at every slot of ten nine-move rotations', () => {
  const order = [
    'cluck',
    'quake',
    'trojan',
    'dung',
    'napalm',
    'bovine',
    'copter',
    'runaway',
    'gavel',
  ];
  const { data }: { data: FurySave } = JSON.parse(raw);
  assert.ok(data.run?.seed === 1014);
  const tally = data.run.tally;
  for (let offset = 0; offset < 90; offset++) {
    const uses = offset + 89;
    const atHit = uses * 5;
    tally.lastSpecial = { atHit, uses };
    for (const charge of [2, 5]) {
      tally.hits = atHit + charge;
      const text = JSON.stringify({ version: 3, data });
      const save = decodeSave(FURY_SAVE, () => text);
      const s = createFury({ seed: 1014, resume: save.value.run });
      assert.equal(specialCharge(s), charge * 4);
      const old = offset % 9;
      assert.equal(nextSpecial(s), order[old]);
      assert.equal(nextSpecial(s, 1), 'orbital');
      assert.notEqual(nextSpecial(s, 2), 'orbital');
      const saved = encodeSave(FURY_SAVE, save.value);
      const restored = decodeSave(FURY_SAVE, () => saved);
      assert.deepEqual(restored.value.run, save.value.run);
    }
  }
});

void test('a future bill count cannot skip a current player’s next paid move', () => {
  const { data }: { data: FurySave } = JSON.parse(raw);
  assert.ok(data.run?.tally.lastSpecial?.uses === 99);
  const tally = { ...data.run.tally, previousBills: 2 };
  const run = { ...data.run, tally };
  const text = JSON.stringify({ version: 4, data: { ...data, run } });
  const save = decodeSave(FURY_SAVE, () => text);
  const s = createFury({ seed: 1014, resume: save.value.run });
  assert.equal(s.tally.pastOrbitals, 1);
  assert.equal(specialCharge(s), 20);
  assert.equal(nextSpecial(s), 'cluck');
});

void test('an unprinted v9 or v10 bank keeps its earned move before the level twenty laser after a rewrite', () => {
  for (const [uses, id] of [
    [3, 'dung'],
    [5, 'trojan'],
    [12, 'napalm'],
    [23, 'trojan'],
    [26, 'bovine'],
  ] as const) {
    const atHit = uses * 10;
    for (const version of [9, 10]) {
      for (const kicks of [1, 5, 10]) {
        const tally = { hits: atHit + kicks, lastSpecial: { uses, atHit } };
        const run = { seed: 11, stop: 19, tally };
        const text = JSON.stringify({ version, data: { run } });
        const loaded = decodeSave(FURY_SAVE, () => text);
        assert.equal(loaded.from, 'migrated');
        const saved = encodeSave(FURY_SAVE, loaded.value);
        const resume = decodeSave(FURY_SAVE, () => saved).value.run;
        const s = createFury({ seed: 11, resume });
        assert.equal(
          specialCharge(s),
          version === 9 ? Math.min(20, kicks * 4) : kicks * 2,
        );
        assert.equal(nextSpecial(s), id);
        assert.equal(nextSpecial(s, 1), 'orbital');
      }
    }
  }
});

void test('a v10 repair keeps recorded icons and the old laser pool while an empty meter gets the new debut', () => {
  const lastSpecial = { uses: 3, atHit: 30 };
  function move(tally: object) {
    const run = { seed: 29, stop: 20, tally };
    const text = JSON.stringify({ version: 10, data: { run } });
    const resume = decodeSave(FURY_SAVE, () => text).value.run;
    return nextSpecial(createFury({ seed: 29, resume }));
  }
  assert.equal(
    move({ lastSpecial, hits: 39, drawnSpecial: 'copter' }),
    'copter',
  );
  assert.equal(move({ lastSpecial, hits: 39, orbitalAt: 3 }), 'orbital');
  assert.equal(
    move({ lastSpecial: { uses: 23, atHit: 230 }, hits: 235, orbitalAt: 17 }),
    'orbital',
  );
  assert.equal(
    move({ lastSpecial: { uses: 27, atHit: 270 }, hits: 275, orbitalAt: 17 }),
    'bovine',
  );
  assert.equal(
    move({ lastSpecial: { uses: 4, atHit: 40 }, hits: 40, orbitalAt: 3 }),
    'trojan',
  );
});
