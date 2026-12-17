import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { packageContractProblems } from '../../testkit/src/index.ts';
import * as entry from '../src/index.ts';

void test('@kiln/physics may use core and the deterministic Rapier build, and never the DOM', () => {
  const problems = packageContractProblems(
    readFileSync,
    import.meta.dirname,
    entry,
    ['BODY_STRIDE', 'MAX_LAYERS', 'bodyBudget', 'loadPhysics'],
  );
  assert.deepEqual(problems, []);
});
