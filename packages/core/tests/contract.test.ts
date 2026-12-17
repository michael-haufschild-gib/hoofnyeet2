import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { packageContractProblems } from '../../testkit/src/index.ts';
import * as entry from '../src/index.ts';

void test('@kiln/core imports nothing, compiles without DOM types and exports exactly the determinism kit and shared primitives', () => {
  const problems = packageContractProblems(
    readFileSync,
    import.meta.dirname,
    entry,
    [
      'CHECK_EVERY',
      'createBudget',
      'createGovernor',
      'createScope',
      'decodeSave',
      'DEFAULT_STALL',
      'DEVICE_BUDGETS',
      'dmath',
      'ease',
      'err',
      'encodeSave',
      'eventHash',
      'hashSeed',
      'InputLogRecorder',
      'machine',
      'nextRandom',
      'ok',
      'random',
      'replay',
      'Runner',
      'signal',
      'StateShapeError',
      'stateHash',
      'stream',
    ],
  );
  assert.deepEqual(problems, []);
});
