/**
 * Tests for pnpm gates:list, on the synced fixture of tests/support/synced.mjs
 * and on this repository: each rule with its scopes, each exemption with its
 * owner and last wave, the caps, the meta-gates and the packages.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { gates, gatesInRepo, withSyncedRepo } from './support/synced.mjs';

void test('gates:list prints each rule with its scopes and each exemption with its owner and last wave', () => {
  const result = withSyncedRepo((dir) => gates(dir, 'list'));
  assert.equal(result.code, 0);
  assert.match(
    result.output,
    /kiln-platform-owner +shipped \(not legacy, owns-platform, owns-debug-handle\)/,
  );
  assert.match(
    result.output,
    /kiln-gpu-owner +lib\/fury\/view\/stage\.ts +W9-A +9/,
  );
  assert.match(result.output, /kiln\/hot-no-alloc/);
});

void test('gates:list prints the caps with where they relax, each meta-gate, and each package with its layer and purpose', () => {
  const result = gatesInRepo('list');
  assert.equal(result.code, 0);
  for (const pattern of [
    /fileCodeLines +350 +code lines per file/,
    /apps\/web\/src\/main\.tsx app: @game\/fury, Kiln entries, react, react-dom/,
    /relaxed in tests\/\*\*, packages\/\*\/tests\/\*\*, games\/\*\/tests\/\*\*, apps\/\*\/tests\/\*\*: max-lines max 1000/,
    /generated-fresh +fails on a file matching a manifest `generated` glob/,
    /packages\/core +layer 0 \(imports nothing\): the determinism kit/,
    /kiln\/hot-no-alloc +error: Ban allocation inside functions documented with @hot/,
  ])
    assert.match(result.output, pattern);
});
