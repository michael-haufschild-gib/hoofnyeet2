/**
 * Tests for pnpm gates:sync and the repository's own gate files, against the
 * synced fixture of tests/support/synced.mjs: sync writes each generated part
 * once and a second run writes nothing, it puts exemptions into their rule's
 * ignores and fills the AGENTS.md map, an empty scope is written as
 * `files: []`, and this repository's generated files match its manifest.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { put } from '../../lint-rules/test-support.js';
import { withScope } from '../outputs.mjs';
import { gates, gatesInRepo, read, withSyncedRepo } from './support/synced.mjs';

void test('a second gates:sync writes nothing and gates:check passes on what the first wrote', () => {
  withSyncedRepo((dir) => {
    const rule = read(dir, '.ast-grep/rules/kiln-gpu-owner.yml');
    const again = gates(dir, 'sync');
    assert.match(again.output, /every generated file already matches/);
    assert.equal(read(dir, '.ast-grep/rules/kiln-gpu-owner.yml'), rule);
    const result = gates(dir, 'check');
    assert.equal(result.code, 0, result.output);
  });
});

void test('an exemption is written into its rule ignores and gates:sync puts the scope before the rule', () => {
  withSyncedRepo((dir) => {
    const rule = read(dir, '.ast-grep/rules/kiln-gpu-owner.yml');
    assert.match(
      rule,
      /ignores:\n {2}- 'lib\/legacy\/\*\*'\n {2}- 'packages\/render\/src\/\*\*'\n/,
    );
    assert.match(rule, /- 'lib\/fury\/view\/stage\.ts'\nrule:\n/);
  });
});

void test('gates:sync fills the AGENTS.md map from the manifest, and check wants the map once AGENTS.md exists', () => {
  withSyncedRepo((dir) => {
    put(dir, 'AGENTS.md', '# Agents\n');
    const missing = gates(dir, 'check');
    assert.match(missing.output, /AGENTS\.md has no map block/);
    put(
      dir,
      'AGENTS.md',
      '# Agents\n\n<!-- gates:map -->\n<!-- /gates:map -->\n',
    );
    assert.equal(gates(dir, 'sync').code, 0);
    const map = read(dir, 'AGENTS.md');
    assert.match(
      map,
      /\| `packages\/rig-pixi` +\| 3 +\| @kiln\/core, @kiln\/rig, @kiln\/render, pixi\.js +\| - +\|/,
    );
    assert.match(map, /\| `games\/<g>\/src\/sim` +\| game +\| @kiln\/core +\|/);
    assert.match(
      map,
      /\| `apps\/web\/src` +\| app +\| @game\/fury, Kiln entries, react, react-dom +\|/,
    );
    assert.equal(gates(dir, 'check').code, 0);
  });
});

void test('a rule whose scope resolves to no path is written with files: [] so ast-grep scans nothing, not everything', () => {
  const rule = 'id: kiln-view\nrule:\n  pattern: Math.random\n';
  const text = withScope(rule, { files: [], ignores: [] });
  assert.match(text, /^files: \[\]\nrule:$/m);
  assert.equal(/^ignores:/m.test(text), false);
});

void test('the repository generated gate files match its manifest and gates:check passes', () => {
  const result = gatesInRepo('check');
  assert.equal(result.code, 0, result.output);
});
