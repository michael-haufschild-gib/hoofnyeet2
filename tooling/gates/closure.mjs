#!/usr/bin/env node
/**
 * Fury's closure: every repository module that Fury's roots (ROOTS) reach
 * through static, dynamic or type imports. lib/game is the original game's
 * code; only the part of it in this closure is kept, until later waves move
 * it into packages and games/fury.
 *
 *   node tooling/gates/closure.mjs          the lib/game modules in the closure
 *   node tooling/gates/closure.mjs --all    every module in the closure
 *   node tooling/gates/closure.mjs --check  exit 1 when a lib/game file is
 *                                           outside the closure
 */

import { globSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { cruise } from 'dependency-cruiser';
import extractTSConfig from 'dependency-cruiser/config-utl/extract-ts-config';

const root = join(import.meta.dirname, '..', '..');

/** Fury's entry, code, tests and scripts, and the configs that build and test it. */
const ROOTS = [
  'app/main.tsx',
  'app/fury/**',
  'lib/fury/**',
  'tests/fury-*.test.ts',
  'tests/{rng,hash}-vectors.test.ts',
  'tests/support/{fury-bot,golden}.ts',
  'tests/browser/fury-*.ts',
  'scripts/fury-*.mjs',
  'vite.config.ts',
  'playwright.config.ts',
];

const LEGACY = 'lib/game';

const mode = process.argv[2] ?? '';
const closure = await furyClosure();

if (mode === '--check') check(closure);
else {
  const shown =
    mode === '--all'
      ? closure
      : closure.filter((path) => path.startsWith(LEGACY + '/'));
  process.stdout.write(shown.map((path) => path + '\n').join(''));
}

/** Sorted repository paths of every module reachable from ROOTS. */
async function furyClosure() {
  const { options } = createRequire(import.meta.url)(
    join(root, '.dependency-cruiser.cjs'),
  );
  const files = ROOTS.flatMap((pattern) =>
    globSync(pattern, { cwd: root, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => relative(root, join(entry.parentPath, entry.name))),
  );
  const result = await cruise(files, { ...options, baseDir: root }, undefined, {
    tsConfig: extractTSConfig(join(root, options.tsConfig.fileName)),
  });
  const local = result.output.modules.filter(
    (module) =>
      !module.coreModule &&
      !module.couldNotResolve &&
      !module.source.includes('node_modules/'),
  );
  return [...new Set(local.map((module) => module.source))].sort(
    (left, right) => left.localeCompare(right),
  );
}

/** Fails, naming each one, when lib/game holds a file Fury does not reach. */
function check(paths) {
  const reached = new Set(paths);
  const stray = readdirSync(join(root, LEGACY), {
    recursive: true,
    withFileTypes: true,
  })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(root, join(entry.parentPath, entry.name)))
    .filter((path) => !reached.has(path));
  if (stray.length === 0) {
    const count = paths.filter((path) => path.startsWith(LEGACY + '/')).length;
    process.stdout.write(
      `Closure check passed: all ${count} files in ${LEGACY} are reachable from Fury.\n`,
    );
    return;
  }
  process.stderr.write(
    `[AGENT FIX]: ${stray.length} file(s) in ${LEGACY} are outside Fury's closure. ` +
      'Nothing Fury builds, plays or tests imports them, so delete them (git keeps them):\n' +
      stray.map((path) => '  ' + path + '\n').join(''),
  );
  process.exitCode = 1;
}
