#!/usr/bin/env node
/**
 * The code roots and test sets every gate reads, from
 * tooling/gates/manifest.json, each filtered to the paths that exist. A new
 * packages/, games/ or apps/ tree is linted, sized, scanned and tested as soon as it
 * exists; no gate config changes.
 *
 * Manifest fields: `roots` top-level code directories and root config files;
 * `shipped` globs of browser code; `tests.dirs` globs of test-code
 * directories (specs and their helpers); `tests.unit` regex of node:test files;
 * `tests.browser` Playwright spec globs; `tests.golden` golden runners, each
 * run as `node --import tsx <runner> check`; `steps` verify steps with
 * budgets in seconds (check-wiring holds them equal to tooling/verify.sh's).
 *
 *   node tooling/gates/roots.mjs [path...]   the existing roots, then each
 *                                            given path that exists, one per
 *                                            line (the lint script's oxlint
 *                                            arguments)
 */

import { existsSync, globSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const REPO = join(import.meta.dirname, '..', '..');
const MANIFEST = 'tooling/gates/manifest.json';
const NOT_SOURCE = ['**/node_modules/**', '**/dist/**', '**/output/**'];
const manifests = new Map();

/** The parsed manifest of the repository at `root`, read once per root. */
export function readManifest(root = REPO) {
  if (!manifests.has(root)) {
    manifests.set(root, JSON.parse(readFileSync(join(root, MANIFEST), 'utf8')));
  }
  return manifests.get(root);
}

/** The module shared by the browser, affected-spec selection and private benchmark. */
export function webEntry(root = REPO) {
  return 'apps/web/' + readManifest(root).apps.web.entry;
}

/** Manifest roots that exist, in manifest order. */
export function codeRoots(root = REPO) {
  return readManifest(root).roots.filter((path) =>
    existsSync(join(root, path)),
  );
}

/** The existing code roots that are directories. */
export function rootDirectories(root = REPO) {
  return codeRoots(root).filter((path) => isDirectory(root, path));
}

/** Existing directories of shipped code, sorted. */
export function shippedRoots(root = REPO) {
  return expand(root, readManifest(root).shipped).filter((path) =>
    isDirectory(root, path),
  );
}

/** True for a repo-relative path inside test code. */
export function isTestPath(path, root = REPO) {
  return underAny(readManifest(root).tests.dirs).test(path);
}

/**
 * A regex matching a path at or below any of `globs`: `*` stands for one
 * path segment, `**` for any number of them.
 */
export function underAny(globs) {
  const alternatives = globs.map((glob) =>
    globSource(glob.replace(/\/\*\*$/, '')),
  );
  return new RegExp(`^(?:${alternatives.join('|')})(?:/|$)`);
}

/** The regex source of a path glob, unanchored. */
export function globSource(glob) {
  return glob
    .split(/(\*\*\/?|\*)/)
    .map((part) => {
      if (part.startsWith('**')) return '(?:.+/)?';
      if (part === '*') return '[^/]+';
      return part.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('');
}

/** True for a repo-relative path of a node:test file. */
export function isUnitTest(path, root = REPO) {
  return new RegExp(readManifest(root).tests.unit).test(path);
}

/** Every unit test file under the code roots, sorted. */
export function unitTests(root = REPO) {
  const files = expand(
    root,
    rootDirectories(root).map((directory) => `${directory}/**/*.*`),
  );
  return files.filter((path) => isUnitTest(path, root));
}

/** Browser spec files matched by the manifest globs, sorted. */
export function browserSpecs(root = REPO) {
  return expand(root, readManifest(root).tests.browser);
}

/** Golden runners that exist, in manifest order. */
export function goldenRunners(root = REPO) {
  return readManifest(root).tests.golden.filter((path) =>
    existsSync(join(root, path)),
  );
}

/** Verify steps with their budgets: [{name, budgetS}]. */
export function verifySteps(root = REPO) {
  return readManifest(root).steps;
}

/** Sorted repo-relative paths matching `patterns`, outside build output. */
function expand(root, patterns) {
  if (patterns.length === 0) return [];
  return globSync(patterns, { cwd: root, exclude: NOT_SOURCE }).sort(
    (left, right) => left.localeCompare(right),
  );
}

/** True when `path` under `root` is a directory. */
function isDirectory(root, path) {
  return statSync(join(root, path)).isDirectory();
}

if (import.meta.main) {
  const extra = process.argv
    .slice(2)
    .filter((path) => existsSync(join(REPO, path)));
  const paths = [...new Set([...codeRoots(), ...extra])];
  process.stdout.write(paths.map((path) => `${path}\n`).join(''));
}
