import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as entry from '../src/index.ts';

void test('@kiln/testkit may use every package and catalog entry, and exports the package contract the other packages check, ManualClock and scavenges', () => {
  const problems = entry.packageContractProblems(
    readFileSync,
    import.meta.dirname,
    entry,
    ['ManualClock', 'packageContractProblems', 'scavenges'],
  );
  assert.deepEqual(problems, []);
});
