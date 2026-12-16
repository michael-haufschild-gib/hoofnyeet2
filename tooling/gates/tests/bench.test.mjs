/**
 * Tests for `pnpm bench` (tooling/bench/run.mjs): it finds each package's
 * tests/bench suites and tooling/bench/suites, runs each file in its own
 * process with gc exposed, fails when a file does, runs only the suites
 * named, and refuses a name no suite has.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { symlinkSync } from 'node:fs';
import { join } from 'node:path';
import {
  put,
  runScript,
  withTempDirectory,
} from '../../lint-rules/test-support.js';

const repoRoot = join(import.meta.dirname, '..', '..', '..');
const BENCH = join(repoRoot, 'tooling', 'bench', 'run.mjs');

/** A fixture with suites a (passes, needs gc), b (over budget) and tools. */
function withSuites(check) {
  return withTempDirectory((dir) => {
    symlinkSync(join(repoRoot, 'node_modules'), join(dir, 'node_modules'));
    put(
      dir,
      'packages/a/tests/bench/steps.bench.ts',
      "const gc: unknown = Reflect.get(globalThis, 'gc');\nif (typeof gc !== 'function') process.exit(3);\nprocess.stdout.write('a: 2 scavenges per 100k steps\\n');\n",
    );
    put(
      dir,
      'packages/b/tests/bench/poses.bench.ts',
      "process.stdout.write('b: 9 scavenges, budget 2\\n');\nprocess.exitCode = 1;\n",
    );
    put(
      dir,
      'tooling/bench/suites/tools.bench.mjs',
      "process.stdout.write('tools: ok\\n');\n",
    );
    return check(dir);
  });
}

/** Runs the bench runner on `dir` with `args`. */
function bench(dir, ...args) {
  return runScript(BENCH, ['--root', dir, ...args]);
}

void test('running every suite fails when one file is over budget and names it, while the others report ok', () => {
  withSuites((dir) => {
    const result = bench(dir);
    assert.equal(result.code, 1);
    assert.match(
      result.output,
      /a: 2 scavenges per 100k steps\nok +packages\/a\/tests\/bench\/steps\.bench\.ts/,
    );
    assert.match(
      result.output,
      /FAIL {2}packages\/b\/tests\/bench\/poses\.bench\.ts/,
    );
    assert.match(
      result.output,
      /pnpm bench failed: packages\/b\/tests\/bench\/poses\.bench\.ts over budget/,
    );
  });
});

void test('naming suites after -- runs only those, and an unknown name is refused with the suites that exist', () => {
  withSuites((dir) => {
    const some = bench(dir, '--', 'a', 'tools');
    assert.equal(some.code, 0, some.output);
    assert.equal(some.output.includes('poses.bench.ts'), false);
    assert.match(some.output, /pnpm bench passed: 2 file\(s\) within budget/);
    const unknown = bench(dir, 'core');
    assert.equal(unknown.code, 2);
    assert.match(
      unknown.output,
      /no bench suite named core\. Suites: a, b, tools/,
    );
  });
});

void test('--list prints each suite with its files, and a repository without suites passes with nothing to run', () => {
  withSuites((dir) => {
    const listed = bench(dir, '--list');
    assert.match(
      listed.output,
      /^a\n {2}packages\/a\/tests\/bench\/steps\.bench\.ts\nb\n/,
    );
  });
  withTempDirectory((dir) => {
    const empty = bench(dir);
    assert.equal(empty.code, 0);
    assert.match(empty.output, /no bench suites yet/);
  });
});
