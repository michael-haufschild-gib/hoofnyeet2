import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { packageContractProblems } from '../../testkit/src/index.ts';
import * as entry from '../src/index.ts';

void test('@kiln/platform is the page package that owns window and depends on core alone', () => {
  const problems = packageContractProblems(
    readFileSync,
    import.meta.dirname,
    entry,
    [
      'classifyDevice',
      'ControllerMirrors',
      'holdShellControls',
      'InputChords',
      'openStore',
      'prefersReducedData',
      'ProfileMirror',
      'readProfile',
      'STORE_QUIET_MS',
      'webPlatform',
      'WheelStrokes',
    ],
  );
  assert.deepEqual(problems, []);
});
