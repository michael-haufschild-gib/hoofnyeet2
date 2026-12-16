/**
 * Tests for the lock of tooling/verify.sh --all, in the stub repositories of
 * tests/support/verify-repo.mjs: one full run at a time, through a kernel
 * lock that no crashed run leaves behind.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import { join } from 'node:path';
import { put } from '../../lint-rules/test-support.js';
import {
  HELD,
  LOCK,
  inTempDir,
  printed,
  stubRepo,
  verify,
  verifyCall,
} from './support/verify-repo.mjs';

void test('verify --all refuses to start while another run holds the lock, and starts once that run is gone', async () => {
  await inTempDir(async (dir) => {
    stubRepo(dir);
    put(dir, LOCK, '');
    const hold =
      '$| = 1; open(my $f, ">>", $ARGV[0]) or die; flock($f, 2) or die; print "held\\n"; <STDIN>;';
    const holder = spawn('perl', ['-e', hold, join(dir, LOCK)]);
    let refused;
    try {
      const { exited } = await printed(holder, 'held');
      fs.writeFileSync(join(dir, LOCK), `${holder.pid} run-b\n`);
      refused = verify(dir);
      holder.stdin.end();
      await exited;
    } finally {
      holder.kill();
    }
    assert.equal(refused.status, 1);
    assert.match(
      refused.stdout,
      /run-b \(pid \d+\) holds \.logs\/verify\.lock/,
    );
    assert.equal(/format/.test(refused.stdout), false);
    const after = verify(dir);
    assert.match(after.stdout, /2 of \d+ steps failed \(lint, duplication\)/);
  });
});

void test('a lock a crashed run left behind does not block the next run, which still keeps a second one out', async () => {
  await inTempDir(async (dir) => {
    stubRepo(dir, { 'node_modules/.bin/oxfmt': HELD });
    fs.mkdirSync(join(dir, '.logs'));
    fs.symlinkSync('999999 run-crashed', join(dir, LOCK));
    const run = spawn('bash', ...verifyCall(dir, '--all'));
    let first;
    let second;
    try {
      first = await printed(run, 'logs:');
      second = verify(dir);
    } finally {
      put(dir, 'release', '');
    }
    assert.equal(second.status, 1);
    assert.match(second.stdout, /\(pid \d+\) holds \.logs\/verify\.lock/);
    const { status, stdout } = await first.exited;
    assert.equal(status, 1);
    assert.match(stdout, /2 of \d+ steps failed \(lint, duplication\)/);
  });
});
