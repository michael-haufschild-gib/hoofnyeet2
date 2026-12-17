import assert from 'node:assert/strict';
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test, { type TestContext } from 'node:test';
import { approvals, type UpdateRequest } from '../approved';
import type { GoldenRunner, StoredGolden } from '../runner';
import { stampProblems } from '../stamp';
import { rerecord } from '../update';

const ROOT = resolve(import.meta.dirname, '../../..');

const APPROVED = {
  games: {
    walk: {
      rules: [1, 2, 3].map((value) => ({
        value,
        wp: `W${value}`,
        reason: `value ${value}`,
      })),
    },
  },
};

/** The fairness runner of the scratch repository: a file named unfair fails. */
const RUN_TESTS =
  "process.exit(process.argv.some((arg) => arg.includes('unfair')) ? 1 : 0);\n";

const clear = (mean: number, lo: number, hi: number) => ({ mean, lo, hi });

/** The balance sweep of the scratch repository: masher level 2 now clears 0.9, level 3 is not swept. */
const SWEPT = {
  rules: 3,
  skills: {
    masher: [
      { level: 1, clear: clear(0.5, 0.4, 0.6) },
      { level: 2, clear: clear(0.9, 0.8, 1) },
      { level: 3, clear: null },
    ],
  },
};
const BASELINE = {
  rules: 1,
  skills: {
    masher: [
      { level: 1, clear: clear(0.52, 0.45, 0.55) },
      { level: 2, clear: clear(0.5, 0.4, 0.6) },
      { level: 3, clear: clear(0.3, 0.2, 0.4) },
    ],
  },
};

function golden(rules: number, stops: number, score: number): StoredGolden {
  return { header: { rules }, summary: { stops, score } };
}

const json = (value: unknown) => JSON.stringify(value, null, 2) + '\n';

/**
 * A scratch repository, removed after test `t`, holding approved-rules.json
 * for 'walk', the fairness runner, the sweep and two goldens a (3 stops) and
 * b (5 stops) at rules 2; its runner is at rules 3, plays `fresh` and keeps
 * what it writes.
 */
function scratchRepo(
  t: TestContext,
  fresh: Map<string, StoredGolden>,
  fairness: readonly string[] = [],
) {
  const root = mkdtempSync(join(tmpdir(), 'golden-update-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'goldens');
  mkdirSync(join(root, 'tooling/gates'), { recursive: true });
  mkdirSync(join(root, 'tooling/guardrails'), { recursive: true });
  mkdirSync(dir);
  symlinkSync(join(ROOT, 'node_modules'), join(root, 'node_modules'));
  writeFileSync(
    join(root, 'tooling/gates/approved-rules.json'),
    json(APPROVED),
  );
  writeFileSync(join(root, 'tooling/guardrails/run-tests.mjs'), RUN_TESTS);
  writeFileSync(
    join(root, 'sweep.mjs'),
    `import { writeFileSync } from 'node:fs';\nwriteFileSync(process.argv.at(-1), ${JSON.stringify(json(SWEPT))});\n`,
  );
  writeFileSync(join(dir, 'balance.json'), json(BASELINE));
  writeFileSync(join(dir, 'a.json'), json(golden(2, 3, 10)));
  writeFileSync(join(dir, 'b.json'), json(golden(2, 5, 40)));
  const written: Map<string, StoredGolden>[] = [];
  const runner: GoldenRunner = {
    game: 'walk',
    rules: 3,
    rulesSource: 'walk.ts#RULES',
    dir,
    names: () => ['a', 'b'],
    play: () => fresh,
    replayProblems: () => [],
    write: async (goldens) => {
      written.push(new Map(goldens));
    },
    eventTypes: () => [],
    head: [],
    fairness,
    balance: {
      args: ['sweep.mjs'],
      seeds: 2,
      baseline: join(dir, 'balance.json'),
    },
  };
  return { root, runner, written };
}

const ASKED: UpdateRequest = {
  game: 'fury',
  reason: 'keyed streams',
  flags: {},
};

void test('golden:update refuses a bump under which golden a clears 2 stops instead of 3, naming it "a (3 → 2)", and writes nothing', async (t) => {
  const repo = scratchRepo(
    t,
    new Map([
      ['a', golden(3, 2, 10)],
      ['b', golden(3, 6, 40)],
    ]),
  );
  await assert.rejects(rerecord(ASKED, repo.root, repo.runner), {
    message:
      '[AGENT FIX]: golden:update refused: these goldens clear fewer stops than before: a (3 → 2).',
  });
  assert.deepEqual(repo.written, []);
});

void test('golden:update refuses a bump whose fairness tests fail and writes nothing', async (t) => {
  const repo = scratchRepo(
    t,
    new Map([
      ['a', golden(3, 3, 10)],
      ['b', golden(3, 5, 40)],
    ]),
    ['tests/unfair.test.ts'],
  );
  await assert.rejects(rerecord(ASKED, repo.root, repo.runner), {
    message:
      '[AGENT FIX]: golden:update refused: tests/unfair.test.ts fail under the new rules; the change must keep every directive they pin.',
  });
  assert.deepEqual(repo.written, []);
});

void test('golden:update of the approved bump 2 → 3 writes each golden once with its outcome stamp: reason, moved summary fields and the balance rows outside the baseline', async (t) => {
  const repo = scratchRepo(
    t,
    new Map([
      ['a', golden(3, 4, 12)],
      ['b', golden(3, 5, 40)],
    ]),
    ['tests/fair.test.ts'],
  );
  const goldens = await rerecord(ASKED, repo.root, repo.runner);
  assert.equal(repo.written.length, 1);
  assert.deepEqual(repo.written[0], goldens);
  const balance = {
    seeds: 2,
    baselineRules: 1,
    rows: 2,
    outside: [{ skill: 'masher', level: 2, mean: 0.9, lo: 0.4, hi: 0.6 }],
  };
  const stamp = { kind: 'outcome', rules: 3, from: 2, reason: 'keyed streams' };
  assert.deepEqual(goldens.get('a')?.header.update, {
    ...stamp,
    summary: { score: [10, 12], stops: [3, 4] },
    balance,
  });
  assert.deepEqual(goldens.get('b')?.header.update, {
    ...stamp,
    summary: {},
    balance,
  });
  const approved = approvals(repo.root, 'walk', 'rules');
  for (const [, written] of goldens)
    assert.deepEqual(
      stampProblems('walk', written.header, written.summary, approved),
      [],
    );
});
