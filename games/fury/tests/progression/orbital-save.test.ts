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
  assert.equal(resume.tally.previousBills, 1);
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
    assert.equal(specialCharge(s), 5);
    assert.equal(nextSpecial(s), 'quake');
    assert.equal(nextSpecial(s, 7), 'gavel');
    assert.equal(nextSpecial(s, 8), 'orbital');
    assert.equal(nextSpecial(s, 9), 'cluck');
    assert.equal(nextSpecial(s, 18), 'orbital');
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
      assert.equal(specialCharge(s), charge);
      const old = offset % 9;
      assert.equal(nextSpecial(s), order[old]);
      assert.equal(nextSpecial(s, 9 - old), 'orbital');
      assert.equal(nextSpecial(s, 10 - old), 'cluck');
    }
  }
});

void test('a future bill count cannot skip a current player’s next paid move', () => {
  const { data }: { data: FurySave } = JSON.parse(raw);
  assert.ok(data.run?.tally.lastSpecial?.uses === 99);
  data.run.tally.previousBills = 2;
  const save = decodeSave(FURY_SAVE, () => encodeSave(FURY_SAVE, data));
  const s = createFury({ seed: 1014, resume: save.value.run });
  assert.equal(s.tally.previousBills, undefined);
  assert.equal(specialCharge(s), 5);
  assert.equal(nextSpecial(s), 'cluck');
});
