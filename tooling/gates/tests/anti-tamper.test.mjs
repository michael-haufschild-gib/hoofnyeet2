/**
 * Tests for the anti-tamper floors (tooling/lint/anti-tamper.mjs, run by
 * tooling/lint/lint-config-integrity.mjs): every custom rule at error, even
 * one EXPECTED_RULES does not list; manifest caps at or under their floors;
 * manifest `generated` globs of the generated kinds only;
 * tooling/gates/approved-rules.json matching its sha256 pin and well-formed.
 * Fixtures hold the real lint config, manifest, plugin and approved rules.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  copy,
  runScript,
  withTempDirectory,
} from '../../lint-rules/test-support.js';

const repoRoot = join(import.meta.dirname, '..', '..', '..');
const INTEGRITY = join(
  repoRoot,
  'tooling',
  'lint',
  'lint-config-integrity.mjs',
);
const APPROVED = 'tooling/gates/approved-rules.json';

/** Runs the integrity check on a copy of the real configuration after `change`. */
function integrityAfter(change) {
  return withTempDirectory((dir) => {
    copy(dir, '.oxlintrc.json', 'package.json', 'tooling/lint-rules');
    copy(
      dir,
      'tooling/gates/manifest.json',
      'tooling/gates/roots.mjs',
      APPROVED,
    );
    for (const root of ['app', 'apps', 'lib', 'tests', 'scripts'])
      mkdirSync(join(dir, root), { recursive: true });
    change(dir);
    return runScript(INTEGRITY, ['--root', dir]);
  });
}

/** Rewrites a JSON file of the fixture through `edit`. */
function editJson(dir, path, edit) {
  const value = JSON.parse(readFileSync(join(dir, path), 'utf8'));
  edit(value);
  writeFileSync(join(dir, path), `${JSON.stringify(value, null, 2)}\n`);
}

void test('the real lint configuration, manifest caps and approved rules pass the anti-tamper floors', () => {
  const result = integrityAfter(() => {});
  assert.equal(result.code, 0, result.output);
  assert.match(
    result.output,
    /every custom rule at error, manifest caps within their floors, generated globs of the generated kinds only, approved rules pinned/,
  );
});

void test('a custom rule the plugin exports but the config sets to warn fails, though EXPECTED_RULES never lists it', () => {
  const result = integrityAfter((dir) =>
    editJson(dir, '.oxlintrc.json', (config) => {
      config.rules['kiln/hot-no-alloc'] = 'warn';
    }),
  );
  assert.equal(result.code, 1);
  assert.match(
    result.output,
    /`kiln\/hot-no-alloc` is exported by \.\/tooling\/lint-rules\/index\.js but set to "warn"/,
  );
});

void test('a manifest cap raised above its floor fails, and one lowered under it passes', () => {
  const raised = integrityAfter((dir) =>
    editJson(dir, 'tooling/gates/manifest.json', (manifest) => {
      manifest.caps.fileCodeLines = 400;
    }),
  );
  assert.equal(raised.code, 1);
  assert.match(
    raised.output,
    /caps\.fileCodeLines is 400; it must be an integer at or under its floor 350/,
  );
  const lowered = integrityAfter((dir) =>
    editJson(dir, 'tooling/gates/manifest.json', (manifest) => {
      manifest.caps.folderFiles = 12;
    }),
  );
  assert.equal(lowered.code, 0, lowered.output);
});

void test('a generated glob outside the generated kinds fails, so no manifest edit lifts the size cap off authored code, and fewer kinds pass', () => {
  const widened = integrityAfter((dir) =>
    editJson(dir, 'tooling/gates/manifest.json', (manifest) => {
      manifest.generated.push('packages/core/src/**', 'tests/golden/**');
    }),
  );
  assert.equal(widened.code, 1);
  for (const glob of ['packages/core/src/\\*\\*', 'tests/golden/\\*\\*'])
    assert.match(
      widened.output,
      new RegExp(
        `\`generated\` lists \`${glob}\`, which is not a generated kind`,
      ),
    );
  const narrowed = integrityAfter((dir) =>
    editJson(dir, 'tooling/gates/manifest.json', (manifest) => {
      manifest.generated = ['**/*.gen.ts', '.guardrails/jscpd-baseline.json'];
    }),
  );
  assert.equal(narrowed.code, 0, narrowed.output);
});

void test('an approved rules value added without updating the pin fails on its sha256', () => {
  const result = integrityAfter((dir) =>
    editJson(dir, APPROVED, (approved) => {
      approved.games.fury.rules.push({
        value: 4,
        wp: 'W99',
        reason: 'unplanned',
      });
    }),
  );
  assert.equal(result.code, 1);
  assert.match(
    result.output,
    /approved-rules\.json has sha256 [0-9a-f]{64}, but tooling\/lint\/anti-tamper\.mjs pins/,
  );
});

void test('approved rules out of order or deleted fail, so golden:update cannot read an unreviewed list', () => {
  const skipped = integrityAfter((dir) =>
    editJson(dir, APPROVED, (approved) => {
      approved.games.fury.viewRules.splice(1, 1);
    }),
  );
  assert.match(
    skipped.output,
    /games\.fury\.viewRules must list \{value, wp, reason\} entries with values 1, 2, 3/,
  );
  const deleted = integrityAfter((dir) => rmSync(join(dir, APPROVED)));
  assert.equal(deleted.code, 1);
  assert.match(deleted.output, /approved-rules\.json is missing; restore it/);
});
