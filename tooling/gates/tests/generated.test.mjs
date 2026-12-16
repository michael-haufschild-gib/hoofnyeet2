/**
 * Tests for generated-fresh (tooling/gates/generated.mjs): every file a
 * manifest `generated` glob matches has exactly one generator, and each
 * generator names its command, a verify step that holds its files fresh, and
 * globs inside `generated` that match a file; a *.gen.* generator is re-run
 * in a temporary copy and must write the committed files byte for byte.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { generatedProblems } from '../generated.mjs';
import { readManifest } from '../roots.mjs';
import { put, withTempDirectory } from '../../lint-rules/test-support.js';

const repoRoot = join(import.meta.dirname, '..', '..', '..');
const STEPS = [{ name: 'golden' }, { name: 'unit-tests' }];
const GOLDENS = {
  name: 'goldens',
  files: ['tests/golden/**'],
  run: 'pnpm golden:record',
  fresh: 'golden',
};

/** The problems for a fixture holding `files` under the given manifest parts. */
function problemsFor(files, manifest) {
  return withTempDirectory((dir) => {
    for (const path of files) put(dir, path, '{}\n');
    return generatedProblems(dir, { steps: STEPS, ...manifest });
  });
}

void test('a generated file no generator writes fails, naming the file and the fix, while a claimed one passes', () => {
  const problems = problemsFor(
    ['tests/golden/a.json', 'games/x/src/levels.gen.json'],
    {
      generated: ['**/*.gen.json', 'tests/golden/**'],
      generators: [GOLDENS],
    },
  );
  assert.equal(problems.length, 1);
  assert.match(
    problems[0],
    /games\/x\/src\/levels\.gen\.json is a generated file .* but no `generators` entry writes it/,
  );
});

void test('a generated file claimed by two generators fails, so each file has one command that rewrites it', () => {
  const problems = problemsFor(['tests/golden/a.json'], {
    generated: ['tests/golden/**'],
    generators: [
      GOLDENS,
      { ...GOLDENS, name: 'again', files: ['tests/golden/a.json'] },
    ],
  });
  assert.deepEqual(problems, [
    '[AGENT FIX]: tests/golden/a.json is claimed by generators goldens and again; give each generated file one generator.',
  ]);
});

void test('a generator without a command, with a step verify lacks, or with a glob outside generated or matching nothing fails', () => {
  const problems = problemsFor(['tests/golden/a.json', 'notes/table.json'], {
    generated: ['tests/golden/**', 'tests/fixtures/*.json'],
    generators: [
      { ...GOLDENS, run: '', fresh: 'replay' },
      {
        name: 'stray',
        files: ['notes/table.json', 'tests/fixtures/x.json'],
        run: 'make',
        fresh: 'unit-tests',
      },
    ],
  });
  for (const pattern of [
    /generators\[0\] \(goldens\) needs `run`/,
    /generators\[0\] \(goldens\) names fresh step `replay`, which verify does not run/,
    /generators\[1\] \(stray\) writes `notes\/table\.json`, which no .* `generated` glob covers/,
    /generators\[1\] \(stray\) writes `tests\/fixtures\/x\.json`, but no file matches it/,
  ])
    assert.match(problems.join('\n'), pattern);
});

/** A generator script writing src/table.gen.ts, and src/extra.gen.ts when asked. */
const WRITER = `import { writeFileSync } from 'node:fs';
writeFileSync('src/table.gen.ts', 'export const table = [1, 2, 3];\\n');
if (process.argv[2] === 'extra') writeFileSync('src/extra.gen.ts', 'export {};\\n');
`;
const FRESH_TABLE = 'export const table = [1, 2, 3];\n';

/** The problems of a fixture whose src/table.gen.ts holds `table`, for one generator. */
function rerunFor(table, generator) {
  return withTempDirectory((dir) => {
    put(dir, 'tools/write-table.mjs', WRITER);
    put(dir, 'src/table.gen.ts', table);
    const problems = generatedProblems(dir, {
      steps: STEPS,
      generated: ['**/*.gen.ts'],
      generators: [
        {
          name: 'table',
          files: ['src/*.gen.ts'],
          run: 'node tools/write-table.mjs',
          fresh: 'generated-fresh',
          ...generator,
        },
      ],
    });
    return {
      problems,
      after: readFileSync(join(dir, 'src/table.gen.ts'), 'utf8'),
    };
  });
}

void test('a *.gen.* generator must name generated-fresh as its fresh step, since no verify step replays those files', () => {
  const problems = problemsFor(['src/table.gen.ts'], {
    generated: ['**/*.gen.ts'],
    generators: [
      {
        name: 'table',
        files: ['src/*.gen.ts'],
        run: 'make',
        fresh: 'unit-tests',
      },
    ],
  });
  assert.equal(problems.length, 1);
  assert.match(
    problems[0],
    /generators\[0\] \(table\) writes src\/table\.gen\.ts, which no verify step replays; set its `fresh` to `generated-fresh`/,
  );
});

void test('generated-fresh re-runs a *.gen.ts generator in a copy: what it writes passes, and the working tree is left alone', () => {
  const { problems, after } = rerunFor(FRESH_TABLE, {});
  assert.deepEqual(problems, []);
  assert.equal(after, FRESH_TABLE);
});

void test('a hand-written *.gen.ts behind a generator that writes nothing fails, and so does a hand edit to a generated one', () => {
  const big = Array.from(
    { length: 422 },
    (_, row) => `export const v${row} = ${row};`,
  ).join('\n');
  const faked = rerunFor(`${big}\n`, { run: 'true' });
  assert.equal(faked.problems.length, 1);
  assert.match(
    faked.problems[0],
    /src\/table\.gen\.ts is not written by generator table \(`true`\): re-run without it, the generator did not create it/,
  );
  const edited = rerunFor('export const table = [1, 2, 4];\n', {});
  assert.equal(edited.problems.length, 1);
  assert.match(
    edited.problems[0],
    /src\/table\.gen\.ts differs from what generator table \(`node tools\/write-table\.mjs`\) writes, so it was hand-edited or is stale/,
  );
  assert.equal(edited.after, 'export const table = [1, 2, 4];\n');
});

void test('a generator that writes a file the repository lacks, or exits non-zero, fails generated-fresh', () => {
  const extra = rerunFor(FRESH_TABLE, {
    run: 'node tools/write-table.mjs extra',
  });
  assert.equal(extra.problems.length, 1);
  assert.match(
    extra.problems[0],
    /writes src\/extra\.gen\.ts, which is not in the repository/,
  );
  const failing = rerunFor(FRESH_TABLE, {
    run: 'echo broken table >&2; exit 3',
  });
  assert.equal(failing.problems.length, 1);
  assert.match(
    failing.problems[0],
    /generator table \(`echo broken table >&2; exit 3`\) failed when generated-fresh re-ran it in a copy of the repository: broken table/,
  );
});

void test('every generated file of the repository has one generator with a verify step that holds it fresh', () => {
  assert.deepEqual(generatedProblems(repoRoot, readManifest(repoRoot)), []);
});
