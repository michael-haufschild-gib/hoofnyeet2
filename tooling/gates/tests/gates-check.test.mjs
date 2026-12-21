/**
 * Tests for pnpm gates:check on exemptions and drift, against the synced
 * fixture of tests/support/synced.mjs: a hand edit to a generated scope, an
 * exemption past its wave and one whose file no longer breaks its rule.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { put } from '../../lint-rules/test-support.js';
import {
  editManifest,
  gates,
  read,
  withSyncedRepo,
} from './support/synced.mjs';

void test('a hand edit to a generated scope fails gates:check and names gates:sync as the fix', () => {
  withSyncedRepo((dir) => {
    const path = '.ast-grep/rules/kiln-pure.yml';
    put(dir, path, read(dir, path).replace("  - 'lib/fury/sim.ts'\n", ''));
    const result = gates(dir, 'check');
    assert.equal(result.code, 1);
    const drift =
      /kiln-pure\.yml does not match tooling\/gates\/manifest\.json\. Run `pnpm gates:sync`/;
    assert.match(result.output, drift);
  });
});

void test('an exemption fails gates:check once the manifest wave passes its until, naming its owner', () => {
  withSyncedRepo((dir) => {
    editManifest(dir, (manifest) => {
      manifest.wave = 10;
    });
    const result = gates(dir, 'check');
    assert.equal(result.code, 1);
    const expired =
      /\(kiln-gpu-owner, lib\/fury\/view\/stage\.ts\) expired after wave 9 \(now 10\)\. W9-A must fix/;
    assert.match(result.output, expired);
    assert.equal(/sound\.ts\) expired/.test(result.output), false);
  });
});

void test('an exemption whose file no longer breaks its ast-grep or layering rule fails gates:check', () => {
  withSyncedRepo((dir) => {
    const contact = 'lib/fury/contact.ts';
    put(
      dir,
      contact,
      read(dir, contact).replace('return Infinity;', 'return 1;'),
    );
    editManifest(dir, (manifest) => {
      manifest.exempt.push({
        rule: 'pixi-confined',
        file: 'apps/web/src/main.tsx',
        owner: 'W9-A',
        until: 9,
      });
    });
    const result = gates(dir, 'check');
    assert.equal(result.code, 1);
    assert.match(
      result.output,
      /contact\.ts no longer breaks kiln-pure-nonfinite; remove its exemption/,
    );
    assert.match(
      result.output,
      /apps\/web\/src\/main\.tsx no longer breaks pixi-confined/,
    );
    assert.equal(/fury-arena\.tsx no longer breaks/.test(result.output), false);
  });
});

void test('gates:check reports an app outside the manifest even with a valid web workspace', () => {
  withSyncedRepo((dir) => {
    put(dir, 'apps/stray/src/main.ts', '');
    const result = gates(dir, 'check');
    assert.equal(result.code, 1);
    assert.match(result.output, /apps\/stray has no entry/);
  });
});

void test('a missing Studio project fails the same workspace check even with a valid browser entry', () => {
  withSyncedRepo((dir) => {
    editManifest(dir, (manifest) => {
      manifest.apps.roblox.entry = 'scripts/broken.ts';
    });
    const result = gates(dir, 'check');
    assert.equal(result.code, 1);
    assert.match(result.output, /apps\/roblox\/scripts\/broken\.ts is missing/);
    assert.doesNotMatch(result.output, /apps\/web\/src\/main\.tsx is missing/);
  });
});
