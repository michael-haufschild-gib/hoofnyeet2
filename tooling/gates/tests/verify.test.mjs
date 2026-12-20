/**
 * Tests for tooling/verify.sh, run in the stub repositories of
 * tests/support/verify-repo.mjs: every step runs past failures and the
 * summary lists them, and --diff fails when choosing the affected unit tests
 * fails.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { withTempDirectory } from '../../lint-rules/test-support.js';
import {
  read,
  steps,
  stubRepo,
  verify,
  verifyCall,
} from './support/verify-repo.mjs';

void test('verify --all runs every step past two planted failures, lists both and writes the summary', () => {
  withTempDirectory((dir) => {
    stubRepo(dir);
    const result = verify(dir);
    assert.equal(result.status, 1, result.stdout);
    const total = `2 of ${steps.length} steps failed (lint, duplication)`;
    assert.equal(result.stdout.includes(total), true, result.stdout);
    assert.match(result.stdout, /planted dup/);
    const json = read(join(dir, '.logs/latest/verify-summary.json'));
    const summary = JSON.parse(json);
    assert.deepEqual(summary.failed, ['lint', 'duplication']);
    const names = (list) => list.map((step) => step.name).sort();
    assert.deepEqual(names(summary.steps), names(steps));
    const lint = summary.steps.find((step) => step.name === 'lint');
    assert.match(lint.tail, /planted lint/);
  });
});

void test('verify --all --no-browsers keeps every check except Chromium asset inventory and browser specs', () => {
  withTempDirectory((dir) => {
    stubRepo(dir);
    const [args, options] = verifyCall(dir, '--all');
    const result = spawnSync('bash', [...args, '--no-browsers'], options);
    assert.equal(result.status, 1, result.stdout);
    const summary = JSON.parse(
      read(join(dir, '.logs/latest/verify-summary.json')),
    );
    assert.deepEqual(summary.failed, ['lint', 'duplication']);
    const local = new Set(['asset-inventory', 'e2e']);
    const names = (list) => list.map((step) => step.name).sort();
    assert.deepEqual(
      names(summary.steps),
      names(steps).filter((name) => !local.has(name)),
    );
  });
});

void test('verify --diff fails its unit-tests step when choosing the affected tests fails, instead of running none', () => {
  withTempDirectory((dir) => {
    const broken =
      "console.error('planted selection failure');\nprocess.exit(3);\n";
    stubRepo(dir, { 'tooling/guardrails/affected-tests.mjs': broken });
    spawnSync('git', ['init', '-q'], { cwd: dir });
    const result = verify(dir, '--diff');
    assert.equal(result.status, 1, result.stdout);
    assert.match(result.stdout, /FAIL {2}unit-tests/);
    const log = read(join(dir, '.logs/latest/unit-tests.log'));
    assert.match(log, /planted selection failure/);
  });
});

void test('a worktree hook keeps its index for lint and leaves Git fixtures outside its checkout', () => {
  withTempDirectory((dir) => {
    const probe = [
      '#!/bin/sh',
      'printf "%s|%s" "$GIT_DIR" "$GIT_INDEX_FILE"',
      '',
    ].join('\n');
    stubRepo(dir, { 'node_modules/.bin/pnpm': probe });
    assert.equal(spawnSync('git', ['init', '-q'], { cwd: dir }).status, 0);
    const [args, options] = verifyCall(dir, '--diff');
    const git = join(dir, '.git');
    const index = join(git, 'index');
    options.env.GIT_DIR = git;
    options.env.GIT_INDEX_FILE = index;
    const result = spawnSync('bash', args, options);
    assert.match(result.stdout, /ok +lint-rule-tests/);
    const last = (step) =>
      read(join(dir, '.logs/latest', step + '.log'))
        .split('\n')
        .at(-1);
    assert.equal(last('lint'), git + '|' + index);
    assert.equal(last('lint-rule-tests'), '|');
  });
});
