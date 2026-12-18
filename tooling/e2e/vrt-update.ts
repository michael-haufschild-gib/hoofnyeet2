/**
 * vrt:update (design §6): re-records a game's VRT stills after an approved
 * pixel change, as `pnpm vrt:update --game fury --reason "<why>"`. It
 * refuses (exit 1), before it starts Docker, unless the game declares a
 * VIEW_RULES value that tooling/gates/approved-rules.json approves and that
 * is the next approved value after the one the stills hold
 * (tooling/e2e/view-rules.json). Then it runs `scripts/vrt.sh --update`
 * (Docker: run it through the machine's lock for heavy commands) and, when
 * that passes, records the new value and the reason in view-rules.json.
 */

import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { approvals, bumpRefusal, updateRequest } from '../golden/approved';

const ROOT = resolve(import.meta.dirname, '../..');
/** The VIEW_RULES each game's committed stills were recorded at, and why. */
const STAMPS = join(ROOT, 'tooling/e2e/view-rules.json');
/** Where each game declares VIEW_RULES, next to its RULES. */
const DECLARED = { fury: 'games/fury/src/sim/tuning.ts' } as const;

interface ViewStamp {
  readonly viewRules: number;
  readonly reason: string;
}
interface ViewStamps {
  readonly about: string;
  readonly games: Readonly<Record<string, ViewStamp>>;
}

function readStamps(): ViewStamps {
  const parsed: ViewStamps = JSON.parse(readFileSync(STAMPS, 'utf8'));
  return parsed;
}

/** The VIEW_RULES value the game declares, or null while it declares none. */
async function declared(game: keyof typeof DECLARED): Promise<number | null> {
  const module: unknown = await import(
    pathToFileURL(join(ROOT, DECLARED[game])).href
  );
  const value: unknown =
    typeof module === 'object' && module !== null
      ? Reflect.get(module, 'VIEW_RULES')
      : undefined;
  return typeof value === 'number' && Number.isSafeInteger(value)
    ? value
    : null;
}

/** Why the stills may not be re-recorded at `current`, or null when they may. */
function refusal(
  game: keyof typeof DECLARED,
  recorded: number | undefined,
  current: number | null,
): string | null {
  if (recorded === undefined)
    return `tooling/e2e/view-rules.json has no entry for ${game}; restore it from git.`;
  if (current === null)
    return `${DECLARED[game]} declares no VIEW_RULES, so ${game}'s stills stay at VIEW_RULES ${recorded}. A pixel change declares \`export const VIEW_RULES = <the next approved value>\` there, alone in its commit.`;
  return bumpRefusal(
    approvals(ROOT, game, 'viewRules'),
    'viewRules',
    recorded,
    current,
  );
}

/** Runs vrt:update; resolves to its exit code. */
export async function main(argv: readonly string[]): Promise<number> {
  const asked = updateRequest(
    argv,
    'vrt:update --game fury --reason "<why the pixels change>"',
  );
  if (asked === null) return 2;
  const { game, reason } = asked;
  const stamps = readStamps();
  const viewRules = await declared(game);
  const why = refusal(game, stamps.games[game]?.viewRules, viewRules);
  if (why !== null || viewRules === null) {
    process.stderr.write(
      `[AGENT FIX]: vrt:update refused: ${why ?? 'no VIEW_RULES'}\n`,
    );
    return 1;
  }
  const run = spawnSync('bash', ['scripts/vrt.sh', '--update'], {
    cwd: ROOT,
    stdio: 'inherit',
  });
  if (run.status !== 0) return run.status ?? 1;
  const stamp: ViewStamp = { viewRules, reason };
  const games = { ...stamps.games, [game]: stamp };
  writeFileSync(STAMPS, JSON.stringify({ ...stamps, games }, null, 2) + '\n');
  process.stdout.write(
    `re-recorded ${game}'s stills at VIEW_RULES ${viewRules}\n`,
  );
  return 0;
}

if (import.meta.main) process.exitCode = await main(process.argv.slice(2));
