#!/usr/bin/env node
/**
 * Prints the test files that import any of the given files, directly or
 * transitively, one per line: unit tests by default, the manifest's browser
 * specs with `--browser`. A changed test selects itself. Unit tests are the
 * manifest's `tests.unit` files, so a package's or game's own tests are found
 * the moment they exist. `tooling/verify.sh --diff` runs just these.
 *
 *   node tooling/guardrails/affected-tests.mjs [--browser] <file>...
 */

import { realpathSync } from 'node:fs';
import { cruise } from 'dependency-cruiser';
import { WORKSPACE_BUILTINS, WORKSPACE_RESOLVE } from '../gates/layering.mjs';
import { browserSpecs, unitTests } from '../gates/roots.mjs';
import { argsWithoutRoot, repoRootOf } from './ratchet.mjs';

const MODULE = /\.(ts|tsx|mts|js|mjs|cjs|json|css)$/;

/** Sorted `candidates` that are in `changed` or whose import graph reaches one. */
export async function affectedTests(root, changed, candidates) {
  const modules = changed.filter((file) => MODULE.test(file));
  const chosen = new Set(candidates);
  const direct = modules.filter((file) => chosen.has(file));
  const sources = modules.filter((file) => !chosen.has(file));
  const reaching =
    sources.length === 0 || candidates.length === 0
      ? []
      : await testsReaching(root, sources, candidates);
  return [...new Set([...direct, ...reaching])].sort((left, right) =>
    left.localeCompare(right),
  );
}

/** Candidates whose import graph reaches one of `files`. */
async function testsReaching(root, files, candidates) {
  const pattern = files.map((file) => `^${escapeRegExp(file)}$`).join('|');
  const result = await cruise(candidates, {
    // The resolver reports real paths; a symlinked root would match nothing.
    baseDir: realpathSync(root),
    reaches: pattern,
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    builtInModules: WORKSPACE_BUILTINS,
    enhancedResolveOptions: WORKSPACE_RESOLVE,
  });
  const chosen = new Set(candidates);
  return result.output.modules
    .map((module) => module.source)
    .filter((source) => chosen.has(source));
}

/** Escapes a path for use inside a regular expression. */
function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

if (import.meta.main) {
  const argv = process.argv.slice(2);
  const root = repoRootOf(argv);
  const files = argsWithoutRoot(argv).filter((arg) => !arg.startsWith('--'));
  const candidates = argv.includes('--browser')
    ? browserSpecs(root)
    : unitTests(root);
  const selected = await affectedTests(root, files, candidates);
  process.stdout.write(selected.map((file) => `${file}\n`).join(''));
}
