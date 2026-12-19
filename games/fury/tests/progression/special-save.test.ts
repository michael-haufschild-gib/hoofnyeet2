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
import { nextSpecial, specialCharge } from '../../src/sim/combat/charge';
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
  assert.deepEqual(decoded.value.run, original);
  const s = createFury({ seed: 11, resume: decoded.value.run });
  assert.equal(s.tally.hits, 173);
  assert.equal(specialCharge(s), 5);
  assert.equal(nextSpecial(s), 'quake');
  const bare = decodeSave(FURY_SAVE, (key) =>
    key === FURY_SAVE_KEY ? JSON.stringify(data) : null,
  );
  assert.equal(bare.from, 'legacy');
  assert.deepEqual(bare.value, decoded.value);
  const current = encodeSave(FURY_SAVE, decoded.value);
  assert.equal(JSON.parse(current).version, 4);
  assert.equal(decodeSave(FURY_SAVE, () => current).from, 'current');
});

void test('a special carried into another level survives save, reload and Again with the same move and charge', () => {
  const { state } = recordFury({ seed: 777 }, specialBot, (s) => s.stop === 1);
  const start = state.checkpoint;
  assert.ok((start.tally.lastSpecial?.uses ?? 0) > 0);
  const text = encodeSave(FURY_SAVE, { ...defaultFurySave(), run: start });
  const save = decodeSave(FURY_SAVE, () => text);
  assert.equal(save.from, 'current');
  assert.deepEqual(save.value.run, start);
  const expected = specialCharge(state);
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
  assert.equal(specialCharge(retry), expected);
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
