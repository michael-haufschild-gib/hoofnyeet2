/**
 * The lib guard: a package that must not see the page (core, rig, physics,
 * rig-physics) compiles with lib ES2022 and no ambient types, so `tsc -b`,
 * the typecheck step, fails on any DOM global in its src/. A package of the
 * page (render here) takes the same code. Each case builds a copy of the
 * package and the packages it references in a temporary directory, so the
 * real tree and its tsc cache stay untouched.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

const repoRoot = join(import.meta.dirname, '..', '..', '..');
const tsc = join(repoRoot, 'node_modules', '.bin', 'tsc');
const PLANTED = 'export const where = window.location.href;\n';

/** Reads a JSON file of the repository. */
function readJson(path) {
  return JSON.parse(fs.readFileSync(join(repoRoot, path), 'utf8'));
}

/** `name` and every package its tsconfig references, transitively. */
function withReferences(name, found = new Set()) {
  if (found.has(name)) return found;
  found.add(name);
  const { references = [] } = readJson(`packages/${name}/tsconfig.json`);
  for (const { path } of references) withReferences(basename(path), found);
  return found;
}

/** The npm packages `names` declare, without the workspace ones. */
function npmDependencies(names) {
  const deps = [...names].flatMap((name) =>
    Object.keys(readJson(`packages/${name}/package.json`).dependencies ?? {}),
  );
  return [...new Set(deps)].filter((dep) => !dep.startsWith('@kiln/'));
}

/**
 * Builds packages/<name> in a fresh copy with `files` added to its src/;
 * returns tsc's exit status and output. The packages its tsconfig references
 * are copied with it, so `tsc -b` builds them first.
 */
function buildCopy(name, files) {
  const dir = fs.mkdtempSync(join(tmpdir(), 'kiln-lib-guard-'));
  try {
    fs.cpSync(
      join(repoRoot, 'tsconfig.base.json'),
      join(dir, 'tsconfig.base.json'),
    );
    const packages = withReferences(name);
    for (const copied of packages)
      for (const part of ['package.json', 'tsconfig.json', 'src'])
        fs.cpSync(
          join(repoRoot, 'packages', copied, part),
          join(dir, 'packages', copied, part),
          { recursive: true },
        );
    const pkg = join('packages', name);
    for (const [file, text] of Object.entries(files))
      fs.writeFileSync(join(dir, pkg, 'src', file), text);
    // Only what the page packages' types name (vite/client), the npm packages the copies declare and the copies.
    const links = [
      ...['vite', ...npmDependencies(packages)].map((dep) => [
        join(repoRoot, 'node_modules', dep),
        dep,
      ]),
      ...[...packages].map((copied) => [
        join(dir, 'packages', copied),
        `@kiln/${copied}`,
      ]),
    ];
    for (const [target, dep] of links) {
      fs.mkdirSync(join(dir, 'node_modules', dep, '..'), { recursive: true });
      fs.symlinkSync(target, join(dir, 'node_modules', dep));
    }
    const result = spawnSync(tsc, ['-b', pkg, '--pretty', 'false'], {
      cwd: dir,
      encoding: 'utf8',
    });
    return { status: result.status, output: result.stdout + result.stderr };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

void test('window in packages/core/src fails tsc -b with TS2304 at the planted line', () => {
  const { status, output } = buildCopy('core', { 'planted.ts': PLANTED });
  assert.notEqual(status, 0, output);
  assert.match(
    output,
    /packages\/core\/src\/planted\.ts\(1,\d+\): error TS2304: Cannot find name 'window'/,
  );
});

void test('the copied core package builds cleanly without the planted line, so the failure is the guard', () => {
  const { status, output } = buildCopy('core', {});
  assert.equal(status, 0, output);
});

void test('every package that must not see the page rejects document as core rejects window', () => {
  for (const name of ['rig', 'physics', 'rig-physics']) {
    const { status, output } = buildCopy(name, {
      'planted.ts': 'export const title = document.title;\n',
    });
    assert.notEqual(status, 0, `${name}: ${output}`);
    assert.match(
      output,
      /error TS(?:2304|2584): Cannot find name 'document'/,
      name,
    );
  }
});

void test('a package of the page compiles the same window read, so the lib setting alone decides', () => {
  const { status, output } = buildCopy('render', { 'planted.ts': PLANTED });
  assert.equal(status, 0, output);
});
