import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { packageContractProblems } from '../../testkit/src/index.ts';
import * as entry from '../src/index.ts';

void test('@kiln/rig-physics may combine core, rig and physics, stays off pixi.js and the DOM, and exports Ragdoll', () => {
  const problems = packageContractProblems(
    readFileSync,
    import.meta.dirname,
    entry,
    ['Ragdoll'],
  );
  assert.deepEqual(problems, []);
});
