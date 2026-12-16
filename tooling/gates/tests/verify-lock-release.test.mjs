/**
 * Tests that the lock of tooling/verify.sh --all ends with its run, in the
 * stub repositories of tests/support/verify-repo.mjs, even when a step leaves
 * a process running.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { withTempDirectory } from '../../lint-rules/test-support.js';
import { stubRepo, verify } from './support/verify-repo.mjs';

void test('a process a step leaves running does not hold the lock once its verify run has ended', () => {
  withTempDirectory((dir) => {
    const leak = '#!/bin/sh\n(sleep 3 >/dev/null 2>&1 </dev/null &)\n';
    stubRepo(dir, { 'node_modules/.bin/oxfmt': leak });
    verify(dir);
    const next = verify(dir);
    assert.equal(/holds \.logs\/verify\.lock/.test(next.stdout), false);
    assert.match(next.stdout, /2 of \d+ steps failed \(lint, duplication\)/);
  });
});
