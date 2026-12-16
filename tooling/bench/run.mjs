#!/usr/bin/env node
/**
 * `pnpm bench [-- <suite>...]` runs the benchmark suites. A suite is a
 * package's or game's tests/bench/*.bench.ts (suite `<pkg>` or `<game>`,
 * so `pnpm bench -- core` runs packages/core/tests/bench) or a
 * tooling/bench/suites/<suite>.bench.mjs. Each file runs in its own
 * `node --expose-gc --import tsx` process, so the collections it counts are
 * its own; it prints its measurements and exits non-zero when one is over
 * budget. The run fails when any file does. No suite names run them all;
 * `--list` prints them. `--root <dir>` points it at a fixture repository.
 */

import { spawnSync } from 'node:child_process';
import { globSync } from 'node:fs';
import { argsWithoutRoot, repoRootOf } from '../guardrails/ratchet.mjs';

const SOURCES = [
  {
    glob: 'packages/*/tests/bench/*.bench.ts',
    suite: (path) => path.split('/')[1],
  },
  {
    glob: 'games/*/tests/bench/*.bench.ts',
    suite: (path) => path.split('/')[1],
  },
  {
    glob: 'tooling/bench/suites/*.bench.mjs',
    suite: (path) =>
      path
        .split('/')
        .at(-1)
        .replace(/\.bench\.mjs$/, ''),
  },
];

const argv = process.argv.slice(2);
const root = repoRootOf(argv);
const args = argsWithoutRoot(argv).filter((arg) => arg !== '--');
const suites = discover();
process.exitCode = args.includes('--list') ? list() : run(args);

/** Suite name to its files, every source in order. */
function discover() {
  const found = new Map();
  for (const source of SOURCES)
    for (const path of globSync(source.glob, { cwd: root }).sort()) {
      const name = source.suite(path);
      found.set(name, [...(found.get(name) ?? []), path]);
    }
  return found;
}

/** Prints each suite with its files. */
function list() {
  for (const [name, files] of suites)
    process.stdout.write(
      `${name}\n${files.map((file) => `  ${file}\n`).join('')}`,
    );
  return 0;
}

/** Runs the named suites (all without names); 1 when a file fails, 2 on an unknown name. */
function run(names) {
  const unknown = names.filter((name) => !suites.has(name));
  if (unknown.length > 0) {
    process.stderr.write(
      `[AGENT FIX]: no bench suite named ${unknown.join(', ')}. Suites: ${[...suites.keys()].join(', ') || 'none yet'}. A package's suite is its tests/bench/*.bench.ts.\n`,
    );
    return 2;
  }
  const files = (names.length > 0 ? names : [...suites.keys()]).flatMap(
    (name) => suites.get(name),
  );
  if (files.length === 0) {
    process.stdout.write('pnpm bench: no bench suites yet.\n');
    return 0;
  }
  const failed = files.filter((file) => !runFile(file));
  process.stdout.write(
    failed.length === 0
      ? `pnpm bench passed: ${files.length} file(s) within budget.\n`
      : `pnpm bench failed: ${failed.join(', ')} over budget or broken.\n`,
  );
  return failed.length === 0 ? 0 : 1;
}

/** Runs one bench file in its own process; true when it exits 0. */
function runFile(file) {
  process.stdout.write(`\n$ bench ${file}\n`);
  const started = performance.now();
  const result = spawnSync(
    process.execPath,
    ['--expose-gc', '--import', 'tsx', file],
    { cwd: root, stdio: 'inherit' },
  );
  const seconds = ((performance.now() - started) / 1000).toFixed(1);
  const ok = result.status === 0;
  process.stdout.write(`${ok ? 'ok  ' : 'FAIL'}  ${file}  ${seconds}s\n`);
  return ok;
}
