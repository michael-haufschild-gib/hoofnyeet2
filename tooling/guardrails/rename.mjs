/**
 * `node tooling/guardrails/ratchet.mjs --rename <old> <new>` carries recorded
 * debt across a move: every baseline entry for `<old>` (a file, or a folder
 * and everything below it) is re-keyed to `<new>`. Run it in the commit that
 * moves the files, after the move, so a moved file keeps its ceiling instead
 * of failing as new debt or leaving a stale entry behind.
 *
 * It refuses unless the move happened (`<old>` gone, `<new>` present) and
 * when `<new>` already has entries of its own, so it cannot merge debt into
 * another file. Of the six baselines, the duplicate-export and jscpd ones
 * are keyed by export name and clone content, not by path, so a move leaves
 * them valid.
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  fieldsOf,
  keyOf,
  readEntries,
  writeEntries,
} from './baseline-entries.mjs';

/** Count baselines keyed by path, with their key fields and count field. */
const COUNT_BASELINES = [
  {
    path: '.ast-grep/lint-baseline.json',
    fields: ['rule', 'file'],
    countField: 'count',
  },
  {
    path: '.guardrails/file-size-allowlist.json',
    fields: ['file'],
    countField: 'lines',
  },
  {
    path: '.guardrails/tsc-strict-baseline.json',
    fields: ['file', 'code'],
    countField: 'count',
  },
];

/** dependency-cruiser's known violations: from, to and cycle steps are paths. */
const KNOWN_VIOLATIONS = '.guardrails/depcruise-known-violations.json';

/**
 * Re-keys every baseline from `from` to `to` in the repository at `root`.
 * Returns the problems that stopped it (nothing written then) or the lines
 * to print.
 */
export function renameInBaselines(root, from, to) {
  const problems = moveProblems(root, from, to);
  if (problems.length > 0) return { problems, lines: [] };
  const rename = renamer(from, to);
  const results = [
    ...COUNT_BASELINES.map((baseline) => renamedCounts(root, baseline, rename)),
    renamedViolations(root, rename),
  ];
  const collisions = results.flatMap((result) => result.collisions);
  if (collisions.length > 0)
    return {
      problems: collisions.map((key) => collisionProblem(to, key)),
      lines: [],
    };
  for (const result of results) if (result.changed > 0) result.write();
  return {
    problems: [],
    lines: results.map(
      (result) =>
        `${result.path}: ${result.changed} entr${result.changed === 1 ? 'y' : 'ies'} re-keyed`,
    ),
  };
}

/** Maps a repo path at or below `from` to the same place below `to`. */
function renamer(from, to) {
  return (path) => {
    if (path === from) return to;
    return path.startsWith(`${from}/`)
      ? `${to}${path.slice(from.length)}`
      : path;
  };
}

/** A moved file whose new path already had baseline entries. */
function collisionProblem(to, key) {
  return `[AGENT FIX]: ${to} already has its own baseline entry (${fieldsOf(key).join(' ')}); --rename only carries a moved file's counts. Fix the debt in one of the two files instead of merging their counts.`;
}

/** The move must have happened: `from` gone, `to` present, both distinct. */
function moveProblems(root, from, to) {
  if (!from || !to || from === to)
    return [
      '[AGENT FIX]: usage: node tooling/guardrails/ratchet.mjs --rename <old path> <new path> (two different repo paths).',
    ];
  if (existsSync(join(root, from)))
    return [
      `[AGENT FIX]: ${from} still exists. --rename carries counts across a move: move the files first, then run it in the same commit.`,
    ];
  if (!existsSync(join(root, to)))
    return [
      `[AGENT FIX]: ${to} does not exist. Move ${from} there first, or fix the path.`,
    ];
  return [];
}

/** One count baseline with its path field renamed, unwritten. */
function renamedCounts(root, { path, fields, countField }, rename) {
  const full = join(root, path);
  const before = readEntries(full, fields, countField);
  const after = new Map();
  const collisions = [];
  let changed = 0;
  for (const [key, count] of before) {
    const values = fieldsOf(key);
    const index = fields.indexOf('file');
    const moved = rename(values[index]);
    if (moved !== values[index]) changed += 1;
    values[index] = moved;
    const next = keyOf(...values);
    if (after.has(next)) collisions.push(next);
    after.set(next, count);
  }
  return {
    path,
    changed,
    collisions,
    write: () => writeEntries(full, after, fields, countField),
  };
}

/** The known depcruise violations with every path renamed, unwritten. */
function renamedViolations(root, rename) {
  const full = join(root, KNOWN_VIOLATIONS);
  const violations = existsSync(full)
    ? JSON.parse(readFileSync(full, 'utf8'))
    : [];
  const step = (entry) =>
    typeof entry === 'string'
      ? rename(entry)
      : { ...entry, name: rename(entry.name) };
  const renamed = violations.map((violation) => ({
    ...violation,
    from: rename(violation.from),
    to: rename(violation.to),
    ...(violation.cycle ? { cycle: violation.cycle.map(step) } : {}),
  }));
  const changed = renamed.filter(
    (violation, index) =>
      JSON.stringify(violation) !== JSON.stringify(violations[index]),
  ).length;
  return {
    path: KNOWN_VIOLATIONS,
    changed,
    collisions: [],
    write: () => writeFileSync(full, `${JSON.stringify(renamed, null, 2)}\n`),
  };
}
