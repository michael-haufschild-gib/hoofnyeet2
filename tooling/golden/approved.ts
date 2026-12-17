/**
 * The rules values tooling/gates/approved-rules.json approves for each game:
 * `rules` (outcome changes, re-recorded by golden:update) and `viewRules`
 * (pixel changes, re-recorded by vrt:update). Neither tool re-records under
 * a value this file does not list.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

/** Which of a game's two rules lists. */
export type RulesKind = 'rules' | 'viewRules';

/** One approved value, the work package that bumps to it and why. */
export interface Approval {
  readonly value: number;
  readonly wp: string;
  readonly reason: string;
}

/** The file, relative to the repository root. */
export const APPROVED_RULES = 'tooling/gates/approved-rules.json';

function isApproval(entry: unknown): entry is Approval {
  if (typeof entry !== 'object' || entry === null) return false;
  const value: unknown = Reflect.get(entry, 'value');
  const reason: unknown = Reflect.get(entry, 'reason');
  return Number.isSafeInteger(value) && typeof reason === 'string';
}

/**
 * The approved `kind` values of `game`, in file order (ascending, which
 * tooling/lint/anti-tamper.mjs holds). Throws an [AGENT FIX] error when the
 * file has no such list.
 */
export function approvals(
  root: string,
  game: string,
  kind: RulesKind,
): Approval[] {
  const parsed: unknown = JSON.parse(
    readFileSync(join(root, APPROVED_RULES), 'utf8'),
  );
  const games: unknown =
    typeof parsed === 'object' && parsed !== null
      ? Reflect.get(parsed, 'games')
      : null;
  const entry: unknown =
    typeof games === 'object' && games !== null
      ? Reflect.get(games, game)
      : null;
  const list: unknown =
    typeof entry === 'object' && entry !== null
      ? Reflect.get(entry, kind)
      : null;
  if (!Array.isArray(list) || !list.every(isApproval))
    throw new Error(
      `[AGENT FIX]: ${APPROVED_RULES} lists no ${kind} for ${game}. A value is approved there, with its work package and reason, before the package that bumps to it starts.`,
    );
  return list;
}

/** The first approved value above `after`; undefined when none is. */
export function nextApproval(
  list: readonly Approval[],
  after: number,
): Approval | undefined {
  return list.find((entry) => entry.value > after);
}

/**
 * Why `current` may not replace `recorded`, or null when it may: it must be
 * approved, and exactly the next approved value after `recorded`.
 */
export function bumpRefusal(
  list: readonly Approval[],
  kind: RulesKind,
  recorded: number,
  current: number,
): string | null {
  const next = nextApproval(list, recorded);
  if (!list.some((entry) => entry.value === current))
    return `${kind} ${current} is not approved in ${APPROVED_RULES} (approved: ${list.map((entry) => entry.value).join(', ')}).`;
  if (current === recorded)
    return `no approved bump: ${kind} is ${current}, the value the recordings already hold. Bump it to ${next === undefined ? 'a value approved first' : `${next.value} (${next.wp}: ${next.reason})`} for an intended change.`;
  if (current !== next?.value)
    return `${kind} ${current} skips the next approved value after ${recorded}${next === undefined ? '' : ` (${next.value}, ${next.wp})`}; bump one approved value at a time.`;
  return null;
}

/** What a re-recording tool was asked for: the game, the reason and its own string flags. */
export interface UpdateRequest {
  readonly game: 'fury';
  readonly reason: string;
  readonly flags: Readonly<Record<string, string | undefined>>;
}

/**
 * Parses `--game <g> --reason "<why>"` and the string `flags` a tool adds;
 * null, after printing `usage`, unless the game is one the tools know
 * (fury) and the reason says something.
 */
export function updateRequest(
  argv: readonly string[],
  usage: string,
  flags: readonly string[] = [],
): UpdateRequest | null {
  const names = ['game', 'reason', ...flags];
  const options = Object.fromEntries(
    names.map((name) => [name, { type: 'string' as const }]),
  );
  const { values } = parseArgs({ args: [...argv], options });
  const text = (name: string) => {
    const value = values[name];
    return typeof value === 'string' ? value : undefined;
  };
  const reason = text('reason')?.trim() ?? '';
  if (text('game') === 'fury' && reason !== '')
    return {
      game: 'fury',
      reason,
      flags: Object.fromEntries(flags.map((name) => [name, text(name)])),
    };
  process.stderr.write(`usage: ${usage}\n`);
  return null;
}
