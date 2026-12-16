/**
 * Tests for tooling/gates/history.mjs: exemptions only shrink and the wave
 * only rises, measured against a base manifest from git (the last commit, the
 * one before it, or the base GitHub Actions names). Fixtures are temporary git
 * repositories holding a manifest.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { realpathSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { historyProblems } from '../history.mjs';
import { put, withTempDirectory } from '../../lint-rules/test-support.js';

const MANIFEST = 'tooling/gates/manifest.json';
const SEED = [
  { rule: 'kiln-gpu-owner', file: 'lib/a.ts', owner: 'W9-A', until: 9 },
  { rule: 'kiln-gpu-owner', file: 'lib/b.ts', owner: 'W9-A', until: 9 },
];

/** Runs `check` in a git repository whose last commit holds `committed`. */
function withHistory(committed, check) {
  return withTempDirectory((dir) => {
    const root = realpathSync(dir);
    const git = (...args) =>
      execFileSync(
        'git',
        [
          '-c',
          'user.name=kiln',
          '-c',
          'user.email=kiln@example.invalid',
          ...args,
        ],
        { cwd: root, encoding: 'utf8' },
      );
    git('init', '-q');
    put(root, MANIFEST, JSON.stringify(committed));
    git('add', MANIFEST);
    git('commit', '-q', '-m', 'manifest');
    return check(root, git);
  });
}

/** The manifest written to the working tree, and the problems found for it outside CI. */
function edited(root, manifest) {
  put(root, MANIFEST, JSON.stringify(manifest));
  return historyProblems(root, manifest, {});
}

void test('an exemption added for a new rule and owner, or a second one for the same pair, fails', () => {
  withHistory({ wave: 2, exempt: SEED }, (root) => {
    const extra = {
      rule: 'kiln-pure',
      file: 'lib/c.ts',
      owner: 'W6-A',
      until: 6,
    };
    const third = { ...SEED[0], file: 'lib/c.ts' };
    const problems = edited(root, { wave: 2, exempt: [...SEED, extra, third] });
    assert.equal(problems.length, 2);
    assert.match(
      problems[0],
      /adds a kiln-gpu-owner exemption for lib\/c\.ts \(owner W9-A\) that HEAD does not have\. Exemptions only shrink/,
    );
    assert.match(
      problems[1],
      /adds a kiln-pure exemption for lib\/c\.ts \(owner W6-A\) that HEAD does not have/,
    );
  });
});

void test('moving an exempted file passes once its old path is gone, removing one passes, and pushing its until later fails', () => {
  withHistory({ wave: 2, exempt: SEED }, (root) => {
    const moved = [{ ...SEED[0], file: 'games/fury/src/view/a.ts' }, SEED[1]];
    assert.deepEqual(edited(root, { wave: 2, exempt: moved }), []);
    assert.deepEqual(edited(root, { wave: 2, exempt: [SEED[1]] }), []);
    const later = [{ ...SEED[0], until: 10 }, SEED[1]];
    const problems = edited(root, { wave: 2, exempt: later });
    assert.deepEqual(problems.length, 1);
    assert.match(
      problems[0],
      /moves the until of W9-A's kiln-gpu-owner exemption for lib\/a\.ts from 9 \(HEAD\) to 10/,
    );
    const movedLater = [{ ...moved[0], until: 10 }, SEED[1]];
    assert.match(
      edited(root, { wave: 2, exempt: movedLater }).join('\n'),
      /exemption for games\/fury\/src\/view\/a\.ts from 9 \(HEAD\) to 10/,
    );
  });
});

void test('pointing an exemption at another file while its old file still exists is a new exemption and fails', () => {
  withHistory({ wave: 2, exempt: SEED }, (root) => {
    put(root, 'lib/a.ts', 'export const fixed = 1;\n');
    const repointed = [{ ...SEED[0], file: 'lib/c.ts' }, SEED[1]];
    const problems = edited(root, { wave: 2, exempt: repointed });
    assert.equal(problems.length, 1);
    assert.match(
      problems[0],
      /adds a kiln-gpu-owner exemption for lib\/c\.ts \(owner W9-A\) that HEAD does not have/,
    );
    rmSync(join(root, 'lib/a.ts'));
    assert.deepEqual(edited(root, { wave: 2, exempt: repointed }), []);
  });
});

/** Commits a manifest with a third kiln-gpu-owner exemption at wave 3 and returns it. */
function commitGrown(root, git) {
  const grown = {
    wave: 3,
    exempt: [...SEED, { ...SEED[0], file: 'lib/c.ts' }],
  };
  put(root, MANIFEST, JSON.stringify(grown));
  git('commit', '-q', '-am', 'grow');
  return grown;
}

void test('a lower wave fails, and on a clean tree the last commit is compared with the one before it', () => {
  withHistory({ wave: 3, exempt: SEED }, (root, git) => {
    const lowered = edited(root, { wave: 2, exempt: SEED });
    assert.match(lowered[0], /wave went down from 3 \(HEAD\) to 2/);
    const grown = commitGrown(root, git);
    const problems = historyProblems(root, grown, {});
    assert.match(
      problems[0],
      /adds a kiln-gpu-owner exemption for lib\/c\.ts \(owner W9-A\) that HEAD~1 does not have/,
    );
  });
});

/** The problems of a GitHub push run whose event names `before`. */
function afterPush(root, manifest, before) {
  put(root, '.event.json', JSON.stringify({ before }));
  return historyProblems(root, manifest, {
    GITHUB_EVENT_NAME: 'push',
    GITHUB_EVENT_PATH: join(root, '.event.json'),
  });
}

void test('in GitHub Actions a pull request compares with its base branch and a push with the commit it started from', () => {
  withHistory({ wave: 3, exempt: SEED }, (root, git) => {
    const seeded = git('rev-parse', 'HEAD').trim();
    git('update-ref', 'refs/remotes/origin/main', seeded);
    const grown = commitGrown(root, git);
    put(root, 'notes.txt', 'later\n');
    git('add', 'notes.txt');
    git('commit', '-q', '-m', 'later');
    assert.deepEqual(historyProblems(root, grown, {}), []);
    const pull = historyProblems(root, grown, { GITHUB_BASE_REF: 'main' });
    assert.match(
      pull[0],
      /lib\/c\.ts \(owner W9-A\) that [0-9a-f]{40} does not have/,
    );
    const push = afterPush(root, grown, seeded);
    assert.match(
      push[0],
      new RegExp(`lib/c\\.ts \\(owner W9-A\\) that ${seeded} does not have`),
    );
    assert.deepEqual(afterPush(root, grown, '0'.repeat(40)), []);
  });
});

void test('the commit that first adds exemptions seeds them, and a tree outside git has no history to compare', () => {
  withHistory({ wave: 1 }, (root) => {
    assert.deepEqual(edited(root, { wave: 1, exempt: SEED }), []);
  });
  withTempDirectory((dir) => {
    put(dir, MANIFEST, '{}');
    assert.deepEqual(historyProblems(dir, { wave: 0, exempt: SEED }, {}), []);
  });
});
