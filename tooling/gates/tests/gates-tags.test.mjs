/**
 * Tests for pnpm gates:check on layer tags and descriptions, against the
 * synced fixture of tests/support/synced.mjs: a transitional file with no
 * layer tag or two, an undescribed package, an unknown game folder and a tag
 * no gate reads.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { put } from '../../lint-rules/test-support.js';
import { editManifest, gates, withSyncedRepo } from './support/synced.mjs';

void test('a transitional file with no layer tag, or with two, fails gates:check', () => {
  withSyncedRepo((dir) => {
    put(dir, 'lib/fury/extra.ts', 'export const extra = 1;\n');
    editManifest(dir, (manifest) => {
      manifest.tagged.pure.push('lib/fury/save.ts');
    });
    const result = gates(dir, 'check');
    assert.equal(result.code, 1);
    assert.match(result.output, /lib\/fury\/extra\.ts carries no layer tag/);
    assert.match(
      result.output,
      /lib\/fury\/save\.ts carries pure and legacy-io/,
    );
  });
});

void test('an undescribed package, an unknown game folder or a tag no gate reads fails gates:check', () => {
  withSyncedRepo((dir) => {
    put(dir, 'packages/extra/package.json', '{}');
    put(dir, 'games/toy/src/extras/a.ts', 'export const a = 1;\n');
    editManifest(dir, (manifest) => {
      manifest.packages.render.tags.push('owns-gpus');
    });
    const result = gates(dir, 'check');
    assert.equal(result.code, 1);
    for (const pattern of [
      /packages\/extra has no entry in tooling\/gates\/manifest\.json `packages`/,
      /games\/toy\/src\/extras is not a folder in/,
      /tag `owns-gpus` in tooling\/gates\/manifest\.json is read by no gate/,
    ])
      assert.match(result.output, pattern);
  });
});
