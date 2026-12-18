/**
 * The stamp golden:update writes into each golden's header: the rules value
 * it re-recorded at, the one before, the reason, how the summary moved and
 * the balance sweep it ran. The golden check validates it on every replay.
 */

import { type Approval, APPROVED_RULES } from './approved';

/** Kept for a golden: [before, after] of each summary field that moved. */
export type StampedDiff = Readonly<Record<string, readonly [unknown, unknown]>>;

/** One balance row whose clear rate left the baseline's 95 % interval. */
export interface OutsideRow {
  readonly skill: string;
  readonly level: number;
  readonly mean: number;
  readonly lo: number;
  readonly hi: number;
}

/** What the balance sweep of an update found against the baseline. */
export interface BalanceRecord {
  readonly seeds: number;
  /** The rules value the baseline (games/fury/tests/golden/fury/balance.json) was swept at. */
  readonly baselineRules: number;
  /** Skill and level rows compared. */
  readonly rows: number;
  readonly outside: readonly OutsideRow[];
}

/**
 * The header stamp. 'outcome': `from` < `rules`, an approved bump, with a
 * balance sweep. 'representation': the same rules, equal summaries and
 * per-tick event types under a declared map, no sweep.
 */
export interface GoldenStamp {
  readonly kind: 'outcome' | 'representation';
  readonly rules: number;
  readonly from: number;
  readonly reason: string;
  readonly summary: StampedDiff;
  readonly balance: BalanceRecord | null;
}

function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null
    ? Reflect.get(value, key)
    : undefined;
}

/**
 * The last rules value each game recorded with `record` before
 * golden:update existed. A game not listed here recorded only its first
 * approved value that way. Every golden above that value carries a stamp.
 */
const UNSTAMPED_THROUGH: Readonly<Record<string, number>> = { fury: 2 };

function isBalanceRecord(value: unknown): boolean {
  const counts = ['seeds', 'baselineRules', 'rows'].every((key) =>
    Number.isSafeInteger(field(value, key)),
  );
  return counts && Array.isArray(field(value, 'outside'));
}

/** Whether `from` fits a stamp of `kind` at `rules`: below it for an outcome, equal for a representation. */
function fromFits(kind: unknown, from: unknown, rules: number): boolean {
  if (typeof from !== 'number') return false;
  return kind === 'outcome' ? from < rules : from === rules;
}

function shapeProblems(
  update: unknown,
  rules: number,
  approved: readonly Approval[],
): string[] {
  const kind = field(update, 'kind');
  const from = field(update, 'from');
  const reason = field(update, 'reason');
  const checks: [ok: boolean, problem: string][] = [
    [
      kind === 'outcome' || kind === 'representation',
      `header.update.kind is ${JSON.stringify(kind)}, not 'outcome' or 'representation'`,
    ],
    [
      field(update, 'rules') === rules,
      `header.update.rules is not the header's rules ${rules}`,
    ],
    [
      approved.some((entry) => entry.value === rules),
      `header.update.rules ${rules} is not approved in ${APPROVED_RULES}`,
    ],
    [
      typeof reason === 'string' && reason.trim() !== '',
      'header.update.reason is empty',
    ],
    [
      fromFits(kind, from, rules),
      `header.update.from ${String(from)} does not fit a ${String(kind)} stamp at rules ${rules}`,
    ],
    [
      kind !== 'outcome' || isBalanceRecord(field(update, 'balance')),
      'header.update.balance holds no balance sweep, which an outcome stamp records',
    ],
  ];
  return checks.filter(([ok]) => !ok).map(([, problem]) => problem);
}

/** Why a golden at `rules` may not lack a stamp: empty at or below the last value `record` wrote unstamped. */
function missingStamp(
  game: string,
  rules: number,
  approved: readonly Approval[],
): string[] {
  const through = UNSTAMPED_THROUGH[game] ?? approved[0]?.value ?? 0;
  if (rules <= through) return [];
  return [
    `no header.update stamp: a ${game} golden at rules ${rules} (above ${through}) is written only by \`pnpm golden:update\``,
  ];
}

/** Each stamped summary field whose after-value is not what the golden's summary holds. */
function summaryProblems(
  update: unknown,
  summary: Readonly<Record<string, unknown>>,
): string[] {
  const diff = field(update, 'summary');
  const pairs = Object.entries(
    typeof diff === 'object' && diff !== null ? diff : {},
  );
  return pairs.flatMap(([name, pair]: [string, unknown]) => {
    const after: unknown = Array.isArray(pair) ? pair[1] : undefined;
    return JSON.stringify(after) === JSON.stringify(summary[name])
      ? []
      : [
          `header.update.summary.${name} ends at ${JSON.stringify(after)}, but the golden's summary holds ${JSON.stringify(summary[name])}`,
        ];
  });
}

/**
 * Every way `game`'s golden lacks the header stamp its rules value needs,
 * or carries one that is malformed or disagrees with the golden. A golden
 * needs no stamp at or below the last value recorded before golden:update
 * existed (fury: 2; another game: its first approved value). `summary` is
 * the golden's own summary, which each stamped field's after-value must
 * equal. Empty for a sound golden.
 */
export function stampProblems(
  game: string,
  header: { readonly rules: number; readonly update?: unknown },
  summary: Readonly<Record<string, unknown>>,
  approved: readonly Approval[],
): string[] {
  if (header.update === undefined)
    return missingStamp(game, header.rules, approved);
  return [
    ...shapeProblems(header.update, header.rules, approved),
    ...summaryProblems(header.update, summary),
  ];
}

/**
 * Each summary field whose value moved, as [before, after] (values compared
 * as JSON; a field one side lacks reads undefined there), sorted by field.
 */
export function summaryChanges(
  before: Readonly<Record<string, unknown>>,
  after: Readonly<Record<string, unknown>>,
): StampedDiff {
  const fields = [
    ...new Set([...Object.keys(before), ...Object.keys(after)]),
  ].sort();
  const moved = fields.filter(
    (name) => JSON.stringify(before[name]) !== JSON.stringify(after[name]),
  );
  return Object.fromEntries(
    moved.map((name) => [name, [before[name], after[name]]]),
  );
}
