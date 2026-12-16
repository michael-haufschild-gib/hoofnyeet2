/**
 * generated-fresh: every generated file has a generator that writes it and a
 * check that fails when the file is stale, so no generated file is
 * hand-edited. Manifest `generated` globs say what is generated (exempt from
 * the size caps; tooling/lint/anti-tamper.mjs keeps them to the generated
 * kinds); manifest `generators` entries {name, files, run, fresh} claim
 * those files: `run` is the command that rewrites them, `fresh` what fails on
 * a stale copy. That is a verify step that replays them (the golden replay, a
 * ratchet's stale-baseline check, a unit test that recomputes a vector file)
 * or, for *.gen.* files, which no step replays, `generated-fresh` itself: it
 * deletes the generator's files in a temporary copy of the repository, re-runs
 * the generator there and fails unless it writes the committed files byte for
 * byte.
 */

import { spawnSync } from 'node:child_process';
import {
  constants,
  cpSync,
  existsSync,
  globSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative } from 'node:path';
import { matchesAny, pathPattern } from './scopes.mjs';

const MANIFEST = 'tooling/gates/manifest.json';
const NOT_SOURCE = ['**/node_modules/**', 'dist/**', 'dist-e2e/**', '.git/**'];

/** Generated kinds no verify step replays; generated-fresh re-runs their generators. */
const RERUN_KINDS = ['**/*.gen.ts', '**/*.gen.json'];
const RERUN_STEP = 'generated-fresh';
const RERUN_TIMEOUT_MS = 120_000;

/** Top-level folders a re-run copy leaves out: history, build output, logs. */
const NOT_COPIED = new Set([
  '.git',
  '.logs',
  'coverage',
  'dist',
  'dist-e2e',
  'output',
  'outputs',
  'test-results',
]);

/** Repo paths of the files matching any of `globs`, sorted. */
export function filesMatching(root, globs) {
  if (globs.length === 0) return [];
  return globSync(globs, {
    cwd: root,
    exclude: NOT_SOURCE,
    withFileTypes: true,
  })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(root, join(entry.parentPath, entry.name)))
    .sort((left, right) => left.localeCompare(right));
}

/**
 * Every generated file no generator claims, every malformed generator, and
 * every *.gen.* file its generator, re-run, does not write as committed.
 */
export function generatedProblems(root, manifest) {
  const generators = manifest.generators ?? [];
  const files = filesMatching(root, manifest.generated);
  const claims = generators.map((generator) =>
    files.filter((path) => matchesAny(path, generator.files ?? [])),
  );
  return [
    ...files.flatMap((path) => claimProblems(path, generators)),
    ...generators.flatMap((generator, index) =>
      generatorProblems(root, manifest, generator, index, claims[index]),
    ),
    ...rerunProblems(root, generators, claims),
  ];
}

/** A generated file needs exactly one generator. */
function claimProblems(path, generators) {
  const claimants = generators.filter((generator) =>
    matchesAny(path, generator.files ?? []),
  );
  if (claimants.length === 1) return [];
  if (claimants.length === 0)
    return [
      `[AGENT FIX]: ${path} is a generated file (${MANIFEST} \`generated\`), but no \`generators\` entry writes it. Write it with a script and register {name, files, run, fresh} for it; never hand-write or hand-edit a generated file.`,
    ];
  return [
    `[AGENT FIX]: ${path} is claimed by generators ${claimants.map((generator) => generator.name).join(' and ')}; give each generated file one generator.`,
  ];
}

/** One generator names its files, its command and what holds them fresh. */
function generatorProblems(root, manifest, generator, index, claimed) {
  const label = `${MANIFEST} generators[${index}] (${generator.name ?? 'unnamed'})`;
  const problems = [];
  if (!hasCommand(generator))
    problems.push(
      `[AGENT FIX]: ${label} needs \`run\`, the command that rewrites its files.`,
    );
  problems.push(...freshProblems(manifest, generator, label, claimed));
  for (const glob of generator.files ?? []) {
    const inside = manifest.generated.some((generated) =>
      new RegExp(pathPattern(generated)).test(glob.replaceAll('*', 'x')),
    );
    if (!inside)
      problems.push(
        `[AGENT FIX]: ${label} writes \`${glob}\`, which no ${MANIFEST} \`generated\` glob covers. Add the glob there, so the caps and the hand-edit guard apply.`,
      );
    else if (filesMatching(root, [glob]).length === 0)
      problems.push(
        `[AGENT FIX]: ${label} writes \`${glob}\`, but no file matches it. Remove the stale glob.`,
      );
  }
  return problems;
}

/** `fresh` is generated-fresh for *.gen.* files, else a step verify runs. */
function freshProblems(manifest, generator, label, claimed) {
  const unreplayed = claimed.find((path) => matchesAny(path, RERUN_KINDS));
  if (unreplayed !== undefined && generator.fresh !== RERUN_STEP)
    return [
      `[AGENT FIX]: ${label} writes ${unreplayed}, which no verify step replays; set its \`fresh\` to \`${RERUN_STEP}\`, so gates:check re-runs it in a temporary copy and fails when the committed file differs.`,
    ];
  if (
    generator.fresh === RERUN_STEP ||
    manifest.steps.some((step) => step.name === generator.fresh)
  )
    return [];
  return [
    `[AGENT FIX]: ${label} names fresh step \`${generator.fresh}\`, which verify does not run. Name the step that re-runs or replays the files and fails when they are stale.`,
  ];
}

/** True for a generator with a command to run. */
function hasCommand(generator) {
  return typeof generator.run === 'string' && generator.run.trim() !== '';
}

/** Re-runs every generated-fresh generator in one temporary copy, in order. */
function rerunProblems(root, generators, claims) {
  const rerun = generators
    .map((generator, index) => ({ generator, files: claims[index] }))
    .filter(
      ({ generator }) =>
        generator.fresh === RERUN_STEP && hasCommand(generator),
    );
  if (rerun.length === 0) return [];
  const scratch = mkdtempSync(join(tmpdir(), 'kiln-generated-'));
  try {
    const copy = copyRepository(root, join(scratch, 'repo'));
    return rerun.flatMap(({ generator, files }) =>
      rerunOne(root, copy, generator, files),
    );
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

/** A copy of the repository (cloned where the file system can), node_modules linked. */
function copyRepository(root, copy) {
  cpSync(root, copy, {
    recursive: true,
    mode: constants.COPYFILE_FICLONE,
    filter: (from, to) => {
      const name = basename(from);
      if (name === 'node_modules') {
        symlinkSync(from, to);
        return false;
      }
      return !(dirname(from) === root && NOT_COPIED.has(name));
    },
  });
  return copy;
}

/** Deletes one generator's files in the copy, runs it there and compares. */
function rerunOne(root, copy, generator, files) {
  for (const path of files) rmSync(join(copy, path), { force: true });
  const label = `generator ${generator.name} (\`${generator.run}\`)`;
  const result = spawnSync('sh', ['-c', generator.run], {
    cwd: copy,
    encoding: 'utf8',
    timeout: RERUN_TIMEOUT_MS,
  });
  if (result.status !== 0)
    return [
      `[AGENT FIX]: ${label} failed when generated-fresh re-ran it in a copy of the repository: ${outputTail(result)}. Fix the generator; its files must come from it alone.`,
    ];
  const unwritten = files.filter((path) => !existsSync(join(copy, path)));
  const differing = files.filter(
    (path) =>
      !unwritten.includes(path) &&
      !readFileSync(join(copy, path)).equals(readFileSync(join(root, path))),
  );
  const uncommitted = filesMatching(copy, generator.files).filter(
    (path) => !files.includes(path),
  );
  return [
    ...unwritten.map(
      (path) =>
        `[AGENT FIX]: ${path} is not written by ${label}: re-run without it, the generator did not create it. A generated file comes from its generator; never hand-write one.`,
    ),
    ...differing.map(
      (path) =>
        `[AGENT FIX]: ${path} differs from what ${label} writes, so it was hand-edited or is stale. Run the generator and commit what it writes.`,
    ),
    ...uncommitted.map(
      (path) =>
        `[AGENT FIX]: ${label} writes ${path}, which is not in the repository. Run the generator and commit what it writes.`,
    ),
  ];
}

/** The last lines a failed command printed, on one line. */
function outputTail(result) {
  const text = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim();
  if (result.error) return result.error.message;
  return text === ''
    ? `exit ${result.status}`
    : text.split('\n').slice(-3).join(' | ');
}
