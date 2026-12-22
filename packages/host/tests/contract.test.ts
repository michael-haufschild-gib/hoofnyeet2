import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { packageContractProblems } from '../../testkit/src/index.ts';
import * as entry from '../src/index.ts';

void test('@kiln/host may assemble core, assets, audio, render and platform for the page and exports the host, reducer, boot and presenter API', () => {
  const problems = packageContractProblems(
    readFileSync,
    import.meta.dirname,
    entry,
    [
      'assembleHost',
      'BOOT_SCHEMA',
      'createHost',
      'extendKiln',
      'FIRST_TIER',
      'HOST_VOICES',
      'hostReducer',
      'INITIAL_HOST',
      'kilnBoot',
      'LEGACY_MAX_DT',
      'legacyPresenter',
      'openBoot',
      'planBoot',
      'prepareHost',
      'PreparedHost',
      'PresentationCadence',
      'RESUME_POLICY',
      'statusOf',
    ],
  );
  assert.deepEqual(problems, []);
});
