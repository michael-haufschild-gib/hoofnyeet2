import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { packageContractProblems } from '../../testkit/src/index.ts';
import * as entry from '../src/index.ts';

void test('@kiln/rig-pixi may combine core, rig, render and pixi.js but never reaches physics, and exports RigView and bake', () => {
  const problems = packageContractProblems(
    readFileSync,
    import.meta.dirname,
    entry,
    ['bake', 'RigView'],
  );
  assert.deepEqual(problems, []);
});
