import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import test from 'node:test';
import { type Approval, bumpRefusal } from '../approved';
import { keepStamps, recordRefusal } from '../check';
import { eventTypeDrift } from '../representation';
import {
  type GoldenRunner,
  loadRunner,
  readGoldens,
  type StoredGolden,
} from '../runner';
import { type GoldenStamp, stampProblems, summaryChanges } from '../stamp';

const ROOT = resolve(import.meta.dirname, '../../..');

const APPROVED: Approval[] = [1, 2, 3, 4].map((value) => ({
  value,
  wp: `W${value}`,
  reason: `value ${value}`,
}));

void test('bumpRefusal lets rules move from 2 to the next approved value 3 only', () => {
  assert.equal(bumpRefusal(APPROVED, 'rules', 2, 3), null);
  assert.equal(
    bumpRefusal(APPROVED, 'rules', 2, 2),
    'no approved bump: rules is 2, the value the recordings already hold. Bump it to 3 (W3: value 3) for an intended change.',
  );
  assert.equal(
    bumpRefusal(APPROVED, 'rules', 2, 4),
    'rules 4 skips the next approved value after 2 (3, W3); bump one approved value at a time.',
  );
  assert.equal(
    bumpRefusal(APPROVED, 'viewRules', 2, 5),
    'viewRules 5 is not approved in tooling/gates/approved-rules.json (approved: 1, 2, 3, 4).',
  );
});

const SOUND: GoldenStamp = {
  kind: 'outcome',
  rules: 3,
  from: 2,
  reason: 'keyed streams',
  summary: { score: [10, 12] },
  balance: { seeds: 200, baselineRules: 1, rows: 72, outside: [] },
};

void test('stampProblems passes an unstamped fury golden at rules 2, an unstamped golden of another game at its first approved value, and a stamp that fits its header and summary', () => {
  assert.deepEqual(
    stampProblems('fury', { rules: 2 }, { score: 10 }, APPROVED),
    [],
  );
  assert.deepEqual(
    stampProblems('walk', { rules: 1 }, { score: 10 }, APPROVED),
    [],
  );
  assert.deepEqual(
    stampProblems('fury', { rules: 3, update: SOUND }, { score: 12 }, APPROVED),
    [],
  );
});

void test('stampProblems fails an unstamped fury golden at rules 3 and an unstamped golden of another game above its first approved value', () => {
  assert.deepEqual(
    stampProblems('fury', { rules: 3 }, { score: 12 }, APPROVED),
    [
      'no header.update stamp: a fury golden at rules 3 (above 2) is written only by `pnpm golden:update`',
    ],
  );
  assert.deepEqual(
    stampProblems('walk', { rules: 2 }, { score: 12 }, APPROVED),
    [
      'no header.update stamp: a walk golden at rules 2 (above 1) is written only by `pnpm golden:update`',
    ],
  );
});

void test('stampProblems fails an outcome stamp without a balance sweep', () => {
  const unswept = { ...SOUND, balance: null };
  assert.deepEqual(
    stampProblems(
      'fury',
      { rules: 3, update: unswept },
      { score: 12 },
      APPROVED,
    ),
    [
      'header.update.balance holds no balance sweep, which an outcome stamp records',
    ],
  );
});

void test('stampProblems names each way a stamp disagrees: kind, rules, approval, reason, from and summary', () => {
  const bad = { ...SOUND, kind: 'tweak', rules: 5, from: 5, reason: ' ' };
  assert.deepEqual(
    stampProblems('fury', { rules: 6, update: bad }, { score: 11 }, APPROVED),
    [
      "header.update.kind is \"tweak\", not 'outcome' or 'representation'",
      "header.update.rules is not the header's rules 6",
      'header.update.rules 6 is not approved in tooling/gates/approved-rules.json',
      'header.update.reason is empty',
      'header.update.from 5 does not fit a tweak stamp at rules 6',
      "header.update.summary.score ends at 12, but the golden's summary holds 11",
    ],
  );
});

void test('a representation stamp keeps from equal to rules', () => {
  const same = { ...SOUND, kind: 'representation', from: 3, balance: null };
  assert.deepEqual(
    stampProblems('fury', { rules: 3, update: same }, { score: 12 }, APPROVED),
    [],
  );
  const bumped = { ...same, from: 2 };
  assert.deepEqual(
    stampProblems(
      'fury',
      { rules: 3, update: bumped },
      { score: 12 },
      APPROVED,
    ),
    ['header.update.from 2 does not fit a representation stamp at rules 3'],
  );
});

void test('eventTypeDrift applies the rename to the old types, drops ignored types on both sides, and names the first tick that parts', () => {
  const map = { rename: { a: 'x' }, ignore: ['b'] };
  assert.equal(
    eventTypeDrift(
      [
        [1, 'a'],
        [2, 'b'],
        [3, 'c'],
      ],
      [
        [1, 'x'],
        [3, 'c'],
      ],
      map,
    ),
    null,
  );
  assert.equal(
    eventTypeDrift(
      [
        [1, 'a'],
        [2, 'c'],
      ],
      [
        [1, 'a'],
        [3, 'c'],
      ],
      { rename: {}, ignore: [] },
    ),
    2,
  );
  assert.equal(
    eventTypeDrift(
      [[1, 'a']],
      [
        [1, 'a'],
        [5, 'z'],
      ],
      { rename: {}, ignore: [] },
    ),
    5,
  );
});

function run(script: string, ...args: string[]) {
  return spawnSync(process.execPath, ['--import', 'tsx', script, ...args], {
    cwd: ROOT,
    encoding: 'utf8',
  });
}

void test('golden:update at the RULES the goldens hold refuses with exit 1 and names the next approved bump', () => {
  const result = run(
    'tooling/golden/update.ts',
    '--game',
    'fury',
    '--reason',
    'x',
  );
  assert.equal(result.status, 1);
  assert.match(
    result.stderr,
    /^\[AGENT FIX\]: golden:update refused: no approved bump: rules is \d+, the value the recordings already hold\./,
  );
});

void test('golden:update and vrt:update without a reason print their usage and exit 2', () => {
  assert.equal(run('tooling/golden/update.ts', '--game', 'fury').status, 2);
  assert.equal(
    run('tooling/e2e/vrt-update.ts', '--game', 'fury', '--reason', '').status,
    2,
  );
});

void test('vrt:update refuses with exit 1 while Fury declares no VIEW_RULES', () => {
  const result = run(
    'tooling/e2e/vrt-update.ts',
    '--game',
    'fury',
    '--reason',
    'x',
  );
  assert.equal(result.status, 1);
  assert.match(
    result.stderr,
    /vrt:update refused: games\/fury\/src\/sim\/tuning\.ts declares no VIEW_RULES, so fury's stills stay at VIEW_RULES 1\./,
  );
});

void test('summaryChanges keeps only the fields that moved, a missing one as undefined, and none for equal summaries', () => {
  const before = { coins: 202, end: 13344, levelSeconds: [24.3, 22.95] };
  const after = {
    coins: 202,
    end: 13400,
    levelSeconds: [24.3, 23.1],
    deaths: 1,
  };
  assert.deepEqual(Object.entries(summaryChanges(before, after)), [
    ['deaths', [undefined, 1]],
    ['end', [13344, 13400]],
    [
      'levelSeconds',
      [
        [24.3, 22.95],
        [24.3, 23.1],
      ],
    ],
  ]);
  assert.deepEqual(summaryChanges(after, { ...after }), {});
});

/** A runner at rules 3 whose goldens named 'drifts' no longer replay. */
function fakeRunner(): GoldenRunner {
  return {
    game: 'walk',
    rules: 3,
    rulesSource: 'walk.ts#RULES',
    dir: '/nowhere',
    names: () => ['a', 'b'],
    play: () => new Map(),
    replayProblems: (golden) =>
      golden.summary['drifts'] === true ? ['state drifts'] : [],
    write: async () => {},
    eventTypes: () => [],
    head: [],
    fairness: [],
    balance: { args: [], seeds: 0, baseline: '/nowhere/balance.json' },
  };
}

function golden(
  rules: number,
  summary: Record<string, unknown> = {},
  update?: GoldenStamp,
): StoredGolden {
  return {
    header: { rules, ...(update === undefined ? {} : { update }) },
    summary,
  };
}

void test('recordRefusal sends goldens of another rules value to golden:update, refuses drifting ones, and passes sound ones', () => {
  const runner = fakeRunner();
  assert.equal(
    recordRefusal(
      runner,
      new Map([
        ['a', golden(2)],
        ['b', golden(3)],
      ]),
    ),
    '[AGENT FIX]: a hold rules other than 3. An outcome change re-records through `pnpm golden:update --game walk --reason "<why>"`, which holds the bump to tooling/gates/approved-rules.json.',
  );
  assert.equal(
    recordRefusal(runner, new Map([['b', golden(3, { drifts: true })]])),
    '[AGENT FIX]: b no longer replay at rules 3. Re-record only for an intended outcome change: bump the rules value, then `pnpm golden:update`.',
  );
  assert.equal(recordRefusal(runner, new Map([['a', golden(3)]])), null);
});

void test('keepStamps carries a stamp at the same rules over to the re-recording and drops one of other rules', () => {
  const fresh = new Map([
    ['a', golden(3)],
    ['b', golden(3)],
  ]);
  const stored = new Map([
    ['a', golden(3, {}, SOUND)],
    ['b', golden(2, {}, { ...SOUND, rules: 2, from: 1 })],
  ]);
  keepStamps(fresh, stored, 3);
  assert.deepEqual(fresh.get('a')?.header.update, SOUND);
  assert.equal(fresh.get('b')?.header.update, undefined);
});

void test("loadRunner loads Fury's 24 recipes including double thumbs, demolition and timeout, siege and the late Boot from disk and refuses a game without one", async () => {
  const runner = await loadRunner(ROOT, 'fury');
  assert.equal(runner.game, 'fury');
  assert.equal(runner.names().length, 24);
  assert.equal(runner.names().includes('timeout-stop12'), true);
  assert.equal(runner.names().includes('demolition-stop12'), true);
  assert.equal(runner.names().includes('siege-stop36'), true);
  assert.equal(runner.names().includes('double-thumb-stop11'), true);
  assert.equal(runner.names().includes('boot-stop48'), true);
  assert.deepEqual([...readGoldens(runner).keys()], [...runner.names()].sort());
  await assert.rejects(
    loadRunner(ROOT, 'walk'),
    /\[AGENT FIX\]: no golden runner for walk/,
  );
});
