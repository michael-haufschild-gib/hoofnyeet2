/**
 * The contract between tooling/golden and a game's golden runner, which
 * exports it as `runner` (Fury's: games/fury/scripts/fury-golden.mjs).
 * tooling/golden checks, records and updates goldens through it and imports
 * no game code, so it builds and type-checks on its own, as the gate fixtures
 * copy it.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { EventTypes } from './representation';
import type { GoldenStamp } from './stamp';

/** A golden as tooling/golden reads it: its header's rules and stamp, and its summary. */
export interface StoredGolden {
  readonly header: { readonly rules: number; update?: GoldenStamp };
  readonly summary: Readonly<Record<string, unknown>>;
}

/** What a game's golden runner exports as `runner`. */
export interface GoldenRunner {
  /** The game id, as approved-rules.json keys it. */
  readonly game: string;
  /** The sim's rules value now. */
  readonly rules: number;
  /** Where that value is declared, as `path#SYMBOL`. */
  readonly rulesSource: string;
  /** The absolute folder of the game's goldens. */
  readonly dir: string;
  /** The recipe names, in recording order. */
  names(): string[];
  /** Every golden recorded afresh at `rules` by its recipe's bot, by name. */
  play(): Map<string, StoredGolden>;
  /** What disagrees with a stored golden when it is replayed; empty when nothing does. */
  replayProblems(golden: StoredGolden): string[];
  /** Writes goldens into `dir` as <name>.json, formatted as the format check wants. */
  write(goldens: ReadonlyMap<string, StoredGolden>, dir: string): Promise<void>;
  /** A golden's events as [tick, type], replayed by the working tree's code. */
  eventTypes(golden: StoredGolden): EventTypes;
  /**
   * For --representation: what HEAD's runner (this module as committed)
   * needs besides tooling/golden to replay HEAD's goldens.
   */
  readonly head: readonly string[];
  /** Unit test files an outcome change must still pass (fairness, directives). */
  readonly fairness: readonly string[];
  /**
   * The balance sweep: the script and arguments (run by node with tsx) that
   * write its JSON report to the path appended to them, the seeds it plays,
   * and the baseline report it is held to.
   */
  readonly balance: {
    readonly args: readonly string[];
    readonly seeds: number;
    readonly baseline: string;
  };
}

/** Where each game's runner lives, relative to the repository root. */
export const RUNNERS: Readonly<Record<string, string>> = {
  fury: 'games/fury/scripts/fury-golden.mjs',
};

const MEMBERS: Readonly<
  Record<string, 'string' | 'number' | 'function' | 'object'>
> = {
  game: 'string',
  rules: 'number',
  rulesSource: 'string',
  dir: 'string',
  names: 'function',
  play: 'function',
  replayProblems: 'function',
  write: 'function',
  eventTypes: 'function',
  head: 'object',
  fairness: 'object',
  balance: 'object',
};

function isGoldenRunner(value: unknown): value is GoldenRunner {
  if (typeof value !== 'object' || value === null) return false;
  return Object.entries(MEMBERS).every(
    ([key, type]) => typeof Reflect.get(value, key) === type,
  );
}

/** Imports `game`'s runner; throws an [AGENT FIX] error when there is none or it lacks a member. */
export async function loadRunner(
  root: string,
  game: string,
): Promise<GoldenRunner> {
  const path = RUNNERS[game];
  if (path === undefined)
    throw new Error(
      `[AGENT FIX]: no golden runner for ${game}; add its path to RUNNERS in tooling/golden/runner.ts.`,
    );
  const module: unknown = await import(pathToFileURL(join(root, path)).href);
  const runner: unknown =
    typeof module === 'object' && module !== null
      ? Reflect.get(module, 'runner')
      : null;
  if (!isGoldenRunner(runner))
    throw new Error(
      `[AGENT FIX]: ${path} must export \`runner\` with ${Object.keys(MEMBERS).join(', ')}, as tooling/golden/runner.ts#GoldenRunner describes.`,
    );
  return runner;
}

/** The goldens on disk by name, sorted (the balance baseline beside them aside). */
export function readGoldens(
  runner: GoldenRunner,
  dir = runner.dir,
): Map<string, StoredGolden> {
  if (!existsSync(dir)) return new Map();
  const baseline = basename(runner.balance.baseline);
  const names = readdirSync(dir)
    .filter((file) => file.endsWith('.json') && file !== baseline)
    .map((file) => file.slice(0, -'.json'.length))
    .sort();
  return new Map(
    names.map((name): [string, StoredGolden] => {
      const golden: StoredGolden = JSON.parse(
        readFileSync(join(dir, `${name}.json`), 'utf8'),
      );
      return [name, golden];
    }),
  );
}
