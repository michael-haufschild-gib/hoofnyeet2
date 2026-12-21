import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { packageContractProblems } from '../../testkit/src/index.ts';
import * as entry from '../src/index.ts';

void test('@kiln/react binds core and host to React in the page and never imports pixi.js', () => {
  const problems = packageContractProblems(
    readFileSync,
    import.meta.dirname,
    entry,
    [
      'GameViewport',
      'useCommand',
      'useGame',
      'useHost',
      'usePreparedHost',
      'useSignal',
    ],
  );
  assert.deepEqual(problems, []);
});
