/**
 * golden:update (design §6): re-records a game's goldens after an approved
 * outcome change, as `pnpm golden:update --game fury --reason "<why>"`,
 * through the game's runner (tooling/golden/runner.ts). Before it writes
 * anything it refuses (exit 1) a rules value that
 * tooling/gates/approved-rules.json does not list or that is not the next
 * approved value after the one the goldens hold (no bump), any golden that
 * clears fewer stops than before, and failing fairness tests. Then it runs
 * the balance sweep against the runner's baseline and writes every golden
 * with the header stamp {kind, rules, from, reason, summary, balance} that
 * `pnpm golden` validates.
 *
 * `--representation <map.json>` re-records a change of state or event shape
 * at the same rules instead: every summary must stay equal and every
 * golden's per-tick event types must equal HEAD's once the map
 * ({rename, ignore}) is applied. It runs no sweep.
 */

import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  approvals,
  bumpRefusal,
  type UpdateRequest,
  updateRequest,
} from './approved';
import {
  eventTypeDrift,
  eventTypesAtHead,
  readRepresentationMap,
  type RepresentationMap,
} from './representation';
import {
  type GoldenRunner,
  loadRunner,
  readGoldens,
  RUNNERS,
  type StoredGolden,
} from './runner';
import {
  type BalanceRecord,
  type GoldenStamp,
  type OutsideRow,
  summaryChanges,
} from './stamp';

const ROOT = resolve(import.meta.dirname, '../..');

type Goldens = ReadonlyMap<string, StoredGolden>;

/** One golden:update run: the repository it works in, the game's runner, the goldens on disk and the reason. */
interface Run {
  readonly root: string;
  readonly runner: GoldenRunner;
  readonly stored: Goldens;
  readonly reason: string;
}

/** Thrown for a refusal: printed as it is, exit 1. */
class Refusal extends Error {}

function refuse(why: string): never {
  throw new Refusal(`[AGENT FIX]: golden:update refused: ${why}`);
}

/** The single rules value every stored golden holds. */
function recordedRules({ runner, stored }: Run): number {
  const values = [
    ...new Set([...stored.values()].map((golden) => golden.header.rules)),
  ];
  const [only] = values;
  if (values.length !== 1 || only === undefined)
    refuse(
      `the goldens in ${runner.dir} hold rules ${values.join(', ') || 'none'}; they must all hold one value. Restore them from git.`,
    );
  return only;
}

function stopsDropped(stored: Goldens, fresh: Goldens): string[] {
  return [...fresh].flatMap(([name, golden]) => {
    const before = stored.get(name)?.summary['stops'];
    const after = golden.summary['stops'];
    const dropped =
      typeof before === 'number' && typeof after === 'number' && after < before;
    return dropped ? [`${name} (${before} → ${after})`] : [];
  });
}

function fairness({ root, runner }: Run): void {
  if (runner.fairness.length === 0) return;
  const run = spawnSync(
    process.execPath,
    ['tooling/guardrails/run-tests.mjs', 'unit', ...runner.fairness],
    {
      cwd: root,
      stdio: 'inherit',
    },
  );
  if (run.status !== 0)
    refuse(
      `${runner.fairness.join(', ')} fail under the new rules; the change must keep every directive they pin.`,
    );
}

interface ClearRow {
  readonly level: number;
  readonly clear: {
    readonly mean: number;
    readonly lo: number;
    readonly hi: number;
  } | null;
}
interface BalanceFile {
  readonly rules: number;
  readonly skills: Readonly<Record<string, readonly ClearRow[]>>;
}

function readBalance(path: string): BalanceFile {
  const parsed: BalanceFile = JSON.parse(readFileSync(path, 'utf8'));
  return parsed;
}

/** One skill's rows that the baseline also has, and those whose clear rate left its interval. */
function compareSkill(
  skill: string,
  baseline: readonly ClearRow[],
  swept: readonly ClearRow[],
) {
  const pairs = swept.flatMap((row) => {
    const base = baseline.find((entry) => entry.level === row.level)?.clear;
    return base === undefined || base === null || row.clear === null
      ? []
      : [{ level: row.level, now: row.clear, base }];
  });
  const outside = pairs
    .filter(({ now, base }) => now.mean < base.lo || now.mean > base.hi)
    .map(
      ({ level, now, base }): OutsideRow => ({
        skill,
        level,
        mean: now.mean,
        lo: base.lo,
        hi: base.hi,
      }),
    );
  return { rows: pairs.length, outside };
}

/** Each skill and level whose new clear rate lies outside the baseline's interval. */
function outsideRows(
  baseline: BalanceFile,
  swept: BalanceFile,
): { rows: number; outside: OutsideRow[] } {
  const skills = Object.entries(swept.skills).map(([skill, rows]) =>
    compareSkill(skill, baseline.skills[skill] ?? [], rows),
  );
  return {
    rows: skills.reduce((sum, skill) => sum + skill.rows, 0),
    outside: skills.flatMap((skill) => skill.outside),
  };
}

/** The runner's balance sweep, held to its baseline. */
function balance({ root, runner }: Run): BalanceRecord {
  const scratch = mkdtempSync(join(tmpdir(), 'kiln-balance-'));
  try {
    const out = join(scratch, 'balance.json');
    const run = spawnSync(
      process.execPath,
      ['--import', 'tsx', ...runner.balance.args, out],
      {
        cwd: root,
        stdio: 'inherit',
      },
    );
    if (run.status !== 0)
      refuse(`the balance sweep (${runner.balance.args.join(' ')}) failed.`);
    const baseline = readBalance(runner.balance.baseline);
    return {
      seeds: runner.balance.seeds,
      baselineRules: baseline.rules,
      ...outsideRows(baseline, readBalance(out)),
    };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

function stamped(
  fresh: Goldens,
  stored: Goldens,
  stamp: Omit<GoldenStamp, 'summary'>,
): Map<string, StoredGolden> {
  const out = new Map<string, StoredGolden>();
  for (const [name, golden] of fresh) {
    const { kind, rules, from, reason, balance: swept } = stamp;
    const summary = summaryChanges(
      stored.get(name)?.summary ?? {},
      golden.summary,
    );
    const update: GoldenStamp = {
      kind,
      rules,
      from,
      reason,
      summary,
      balance: swept,
    };
    out.set(name, { ...golden, header: { ...golden.header, update } });
  }
  return out;
}

/** An approved bump: stops never drop, fairness holds, the sweep is recorded. */
function outcome(run: Run): Map<string, StoredGolden> {
  const { root, runner, stored, reason } = run;
  const from = recordedRules(run);
  const refusal = bumpRefusal(
    approvals(root, runner.game, 'rules'),
    'rules',
    from,
    runner.rules,
  );
  if (refusal !== null)
    refuse(`${refusal} The rules value lives in ${runner.rulesSource}.`);
  const fresh = runner.play();
  const dropped = stopsDropped(stored, fresh);
  if (dropped.length > 0)
    refuse(
      `these goldens clear fewer stops than before: ${dropped.join(', ')}.`,
    );
  fairness(run);
  return stamped(fresh, stored, {
    kind: 'outcome',
    rules: runner.rules,
    from,
    reason,
    balance: balance(run),
  });
}

function representationDrift(
  { root, runner, stored }: Run,
  fresh: Goldens,
  map: RepresentationMap,
): string[] {
  const path = RUNNERS[runner.game] ?? '';
  const head = eventTypesAtHead(root, path, runner.head);
  return [...fresh].flatMap(([name, golden]) => {
    const before = stored.get(name);
    if (before === undefined)
      return [`${name} is new; a representation change adds no golden`];
    if (Object.keys(summaryChanges(before.summary, golden.summary)).length > 0)
      return [`${name}: summary changed`];
    const tick = eventTypeDrift(
      head.get(name) ?? [],
      runner.eventTypes(golden),
      map,
    );
    return tick === null ? [] : [`${name}: event types part at tick ${tick}`];
  });
}

/** The same rules, equal summaries, equal event types under the map. */
function representation(run: Run, mapPath: string): Map<string, StoredGolden> {
  const { runner, stored, reason } = run;
  const rules = recordedRules(run);
  if (rules !== runner.rules)
    refuse(
      `the sim is at rules ${runner.rules} but the goldens hold ${rules}; a representation change keeps the rules value (drop --representation for an outcome change).`,
    );
  const fresh = runner.play();
  const drift = representationDrift(run, fresh, readRepresentationMap(mapPath));
  if (drift.length > 0)
    refuse(`not a representation change: ${drift.join('; ')}.`);
  return stamped(fresh, stored, {
    kind: 'representation',
    rules,
    from: rules,
    reason,
    balance: null,
  });
}

function report(goldens: Goldens): void {
  for (const [name, golden] of goldens) {
    const diff = golden.header.update?.summary ?? {};
    const moved = Object.entries(diff).map(
      ([field, [was, now]]) =>
        `${field} ${JSON.stringify(was)} → ${JSON.stringify(now)}`,
    );
    process.stdout.write(
      `${name}: ${moved.join(', ') || 'summary unchanged'}\n`,
    );
  }
  const outside =
    [...goldens.values()][0]?.header.update?.balance?.outside ?? [];
  for (const row of outside)
    process.stdout.write(
      `balance: ${row.skill} level ${row.level} clears ${row.mean}, outside the baseline's [${row.lo}, ${row.hi}]\n`,
    );
}

/**
 * Re-records `runner`'s goldens as `asked` says, in the repository at
 * `root` (its approved-rules.json, fairness runner and balance sweep), and
 * resolves to the goldens it wrote. Rejects with an [AGENT FIX] refusal,
 * before anything is written, when the change may not be re-recorded.
 */
export async function rerecord(
  asked: UpdateRequest,
  root: string,
  runner: GoldenRunner,
): Promise<Goldens> {
  const run: Run = {
    root,
    runner,
    stored: readGoldens(runner),
    reason: asked.reason,
  };
  const map = asked.flags['representation'];
  const goldens = map === undefined ? outcome(run) : representation(run, map);
  await runner.write(goldens, runner.dir);
  return goldens;
}

/** Runs golden:update; resolves to its exit code. */
export async function main(argv: readonly string[]): Promise<number> {
  const asked = updateRequest(
    argv,
    'golden:update --game fury --reason "<why the outcome changes>" [--representation <map.json>]',
    ['representation'],
  );
  if (asked === null) return 2;
  try {
    const runner = await loadRunner(ROOT, asked.game);
    const goldens = await rerecord(asked, ROOT, runner);
    report(goldens);
    process.stdout.write(
      `re-recorded ${goldens.size} ${runner.game} goldens at rules ${runner.rules}\n`,
    );
    return 0;
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    process.stderr.write(error.message + '\n');
    return 1;
  }
}

if (import.meta.main) process.exitCode = await main(process.argv.slice(2));
