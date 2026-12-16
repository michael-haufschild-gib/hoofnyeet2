/**
 * Two kinds of reference an agent doc or rule message makes besides paths:
 *
 * - a bracketed gate, `[ast-grep:<rule id>]`, `[depcruise:<rule name>]`,
 *   `[oxlint:<rule key>]`, `[gate:<step or meta-gate>]` or
 *   `[test:<path>: what it proves]`, which must name a gate that exists, so
 *   an invariant always ends in something that fails;
 * - `quarry:<path>`, a file of the original game that later waves port, which
 *   must exist at the commit tooling/quarry.json names (git keeps it there).
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { gateNames } from '../registry.mjs';

/** `[kind:name]` for the gate kinds below. */
export const GATE_REFERENCE =
  /\[(ast-grep|depcruise|oxlint|gate|test):([^\]\n]+)\]/g;

/** `quarry:<path>`. */
export const QUARRY_REFERENCE = /\bquarry:([\w@.-][\w@./-]*\w)/g;

const QUARRY = 'tooling/quarry.json';

/**
 * A function telling why a `[kind:name]` reference names no gate of the
 * repository at `root`, or null when it does. Each kind's names load once.
 */
export function gateResolver(root) {
  const known = new Map();
  return (kind, raw) => {
    if (kind === 'test') return testReason(root, raw.split(/[:\s]/)[0]);
    if (!known.has(kind)) known.set(kind, new Set(NAMES[kind](root)));
    const name = raw.trim();
    if (known.get(kind).has(name)) return null;
    return `[${kind}:${name}] names no ${kind} gate (see \`pnpm gates:list\`)`;
  };
}

/** Why a `[test:<path>]` reference misses, or null. */
function testReason(root, path) {
  if (existsSync(join(root, path))) return null;
  return `[test:${path}] names a test file that does not exist`;
}

/** The names each gate kind accepts. */
const NAMES = {
  'ast-grep': (root) => astGrepIds(root),
  depcruise: (root) =>
    (
      createRequire(import.meta.url)(join(root, '.dependency-cruiser.cjs'))
        .forbidden ?? []
    ).map((rule) => rule.name),
  oxlint: (root) =>
    Object.keys(
      JSON.parse(readFileSync(join(root, '.oxlintrc.json'), 'utf8')).rules ??
        {},
    ),
  gate: (root) => gateNames(root),
};

/** Ids of the ast-grep rules. */
function astGrepIds(root) {
  const directory = join(root, '.ast-grep', 'rules');
  if (!existsSync(directory)) return [];
  return readdirSync(directory)
    .filter((name) => name.endsWith('.yml'))
    .map((name) => name.slice(0, -4));
}

/**
 * Why each quarry path is missing at the quarry commit, or null when git has
 * it there; one `git cat-file --batch-check` for all of them.
 */
export function missingQuarryPaths(root, paths) {
  if (paths.length === 0) return [];
  const sha = quarrySha(root);
  if (sha === null) return paths.map(() => `${QUARRY} with a "sha" is missing`);
  const result = spawnSync('git', ['cat-file', '--batch-check'], {
    cwd: root,
    encoding: 'utf8',
    input: paths.map((path) => `${sha}:${path}\n`).join(''),
  });
  if (result.status !== 0)
    return paths.map(
      () => `git cannot read the quarry commit ${sha} (CI needs fetch-depth 0)`,
    );
  return result.stdout
    .trim()
    .split('\n')
    .map((line) =>
      line.endsWith(' missing')
        ? `it is not in the quarry commit ${sha}`
        : null,
    );
}

/** The commit tooling/quarry.json names, or null without one. */
function quarrySha(root) {
  const path = join(root, QUARRY);
  if (!existsSync(path)) return null;
  const { sha } = JSON.parse(readFileSync(path, 'utf8'));
  return typeof sha === 'string' && /^[0-9a-f]{7,40}$/.test(sha) ? sha : null;
}
