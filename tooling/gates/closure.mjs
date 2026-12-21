#!/usr/bin/env node
/**
 * Fury's closure: every repository module that Fury's roots (ROOTS) reach
 * through static, dynamic or type imports. The manifest's `legacy`
 * directories hold engine-grade code a Kiln package replaces; a legacy file
 * stays only while Fury still reaches it, and the wave that wires Fury onto
 * the package deletes it.
 *
 *   node tooling/gates/closure.mjs          the legacy modules in the closure
 *   node tooling/gates/closure.mjs --all    every module in the closure
 *   node tooling/gates/closure.mjs --check  exit 1 when a legacy file is
 *                                           outside the closure
 */

import { existsSync, globSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { cruise } from 'dependency-cruiser';
import extractTSConfig from 'dependency-cruiser/config-utl/extract-ts-config';
import { readManifest, webEntry } from './roots.mjs';

const root = join(import.meta.dirname, '..', '..');

/**
 * Fury's entry, code, tests and scripts, and the configs that build and test
 * it. A legacy file is never a root, so it counts only when one of these
 * imports it.
 */
const ROOTS = [
  webEntry(root),
  'games/fury/src/**',
  'games/fury/tests/**/*.ts',
  'games/fury/scripts/*.mjs',
  'scripts/fury-*.mjs',
  'vite.config.ts',
  'playwright.config.ts',
];

/** The manifest's legacy directories. */
const LEGACY = readManifest(root).legacy;

const mode = process.argv[2] ?? '';
const closure = await furyClosure();

if (mode === '--check') check(closure);
else {
  const shown = mode === '--all' ? closure : closure.filter(isLegacy);
  process.stdout.write(shown.map((path) => path + '\n').join(''));
}

/** True when the repository path is inside a legacy directory. */
function isLegacy(path) {
  return LEGACY.some((dir) => path.startsWith(dir + '/'));
}

/** Sorted repository paths of every module reachable from ROOTS. */
async function furyClosure() {
  const { options } = createRequire(import.meta.url)(
    join(root, '.dependency-cruiser.cjs'),
  );
  const files = ROOTS.flatMap((pattern) =>
    globSync(pattern, { cwd: root, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => relative(root, join(entry.parentPath, entry.name)))
      .filter((path) => !isLegacy(path)),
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

/** Every file under the legacy directories that exist. */
function legacyFiles() {
  return LEGACY.filter((dir) => existsSync(join(root, dir))).flatMap((dir) =>
    readdirSync(join(root, dir), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => relative(root, join(entry.parentPath, entry.name))),
  );
}

/** Fails, naming each one, when a legacy directory holds a file Fury does not reach. */
function check(paths) {
  const reached = new Set(paths);
  const stray = legacyFiles().filter((path) => !reached.has(path));
  const where = LEGACY.join(', ');
  if (stray.length === 0) {
    const count = paths.filter(isLegacy).length;
    process.stdout.write(
      `Closure check passed: all ${count} files in ${where} are reachable from Fury.\n`,
    );
    return;
  }
  process.stderr.write(
    `[AGENT FIX]: ${stray.length} file(s) in ${where} are outside Fury's closure. ` +
      'Nothing Fury builds, plays or tests imports them, so delete them (git keeps them):\n' +
      stray.map((path) => '  ' + path + '\n').join(''),
  );
  process.exitCode = 1;
}
