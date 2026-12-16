/**
 * Tests for `node tooling/guardrails/ratchet.mjs --rename <old> <new>`: the
 * path-keyed baselines (ast-grep, file size, strict tsc, known depcruise
 * violations) follow a moved file or folder, and the command refuses before
 * the move, without the new path, and when the new path has debt of its own.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  put,
  runScript,
  withTempDirectory,
} from '../../lint-rules/test-support.js';

const repoRoot = join(import.meta.dirname, '..', '..', '..');
const RATCHET = join(repoRoot, 'tooling', 'guardrails', 'ratchet.mjs');
const AST_GREP = '.ast-grep/lint-baseline.json';
const SIZES = '.guardrails/file-size-allowlist.json';
const STRICT = '.guardrails/tsc-strict-baseline.json';
const KNOWN = '.guardrails/depcruise-known-violations.json';

/** A fixture with debt recorded for lib/a.ts and lib/dir/b.ts, after `move`. */
function withDebt(move, check) {
  return withTempDirectory((dir) => {
    put(
      dir,
      AST_GREP,
      JSON.stringify([
        { rule: 'no-math-random', file: 'lib/a.ts', count: 2 },
        { rule: 'no-math-random', file: 'lib/dir/b.ts', count: 1 },
      ]),
    );
    put(dir, SIZES, JSON.stringify([{ file: 'lib/a.ts', lines: 400 }]));
    put(
      dir,
      STRICT,
      JSON.stringify([{ file: 'lib/dir/b.ts', code: 'TS2532', count: 3 }]),
    );
    put(
      dir,
      KNOWN,
      JSON.stringify([
        {
          type: 'cycle',
          from: 'lib/dir/b.ts',
          to: 'lib/a.ts',
          rule: { severity: 'error', name: 'no-circular' },
          cycle: [{ name: 'lib/a.ts' }, { name: 'lib/dir/b.ts' }],
        },
      ]),
    );
    move(dir);
    return check(dir);
  });
}

/** Runs --rename in the fixture. */
function rename(dir, from, to) {
  return runScript(RATCHET, ['--rename', from, to, '--root', dir]);
}

/** A baseline file of the fixture, parsed. */
function read(dir, path) {
  return JSON.parse(readFileSync(join(dir, path), 'utf8'));
}

void test('renaming a moved file re-keys it in the ast-grep, file-size and depcruise baselines and keeps its counts', () => {
  withDebt(
    (dir) => put(dir, 'games/fury/src/a.ts', ''),
    (dir) => {
      const result = rename(dir, 'lib/a.ts', 'games/fury/src/a.ts');
      assert.equal(result.code, 0, result.output);
      assert.deepEqual(
        read(dir, AST_GREP).map((entry) => [entry.file, entry.count]),
        [
          ['games/fury/src/a.ts', 2],
          ['lib/dir/b.ts', 1],
        ],
      );
      assert.deepEqual(read(dir, SIZES), [
        { file: 'games/fury/src/a.ts', lines: 400 },
      ]);
      assert.equal(read(dir, KNOWN)[0].to, 'games/fury/src/a.ts');
      assert.match(
        result.output,
        /\.guardrails\/tsc-strict-baseline\.json: 0 entries re-keyed/,
      );
    },
  );
});

void test('renaming a moved folder re-keys every entry below it, cycle steps of the known violations included', () => {
  withDebt(
    (dir) => put(dir, 'games/fury/src/dir/b.ts', ''),
    (dir) => {
      const result = rename(dir, 'lib/dir', 'games/fury/src/dir');
      assert.equal(result.code, 0, result.output);
      assert.deepEqual(read(dir, STRICT), [
        { file: 'games/fury/src/dir/b.ts', code: 'TS2532', count: 3 },
      ]);
      const [known] = read(dir, KNOWN);
      assert.deepEqual(
        [known.from, known.cycle[1].name],
        ['games/fury/src/dir/b.ts', 'games/fury/src/dir/b.ts'],
      );
      assert.deepEqual(
        read(dir, AST_GREP).map((entry) => entry.file),
        ['games/fury/src/dir/b.ts', 'lib/a.ts'],
      );
    },
  );
});

void test('rename refuses before the move, without the new path, and onto a file with debt of its own, writing nothing', () => {
  withDebt(
    (dir) => put(dir, 'lib/a.ts', ''),
    (dir) => {
      assert.match(
        rename(dir, 'lib/a.ts', 'src/a.ts').output,
        /lib\/a\.ts still exists\. --rename carries counts across a move/,
      );
      assert.match(
        rename(dir, 'lib/gone.ts', 'src/gone.ts').output,
        /src\/gone\.ts does not exist/,
      );
      const before = readFileSync(join(dir, AST_GREP), 'utf8');
      const merged = rename(dir, 'lib/dir/b.ts', 'lib/a.ts');
      assert.match(
        merged.output,
        /lib\/a\.ts already has its own baseline entry \(no-math-random lib\/a\.ts\)/,
      );
      assert.equal(readFileSync(join(dir, AST_GREP), 'utf8'), before);
    },
  );
});
