import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { packageContractProblems } from '../../testkit/src/index.ts';
import * as entry from '../src/index.ts';

void test('@kiln/assets may lean on core alone, as a page package that sees DOM types, and exports the catalog, the loader and mediaUrl', () => {
  const problems = packageContractProblems(
    readFileSync,
    import.meta.dirname,
    entry,
    [
      'AssetLoader',
      'LOAD_POLICY',
      'decodableCopy',
      'defineCatalog',
      'mediaUrl',
      'refreshModulePreloads',
      'webMedia',
    ],
  );
  assert.deepEqual(problems, []);
});
