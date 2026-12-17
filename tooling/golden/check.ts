/**
 * The golden check `pnpm golden` runs for each game's runner, and the guard
 * that keeps `record` from writing an outcome change past golden:update.
 */

import { approvals } from './approved';
import { type GoldenRunner, readGoldens, type StoredGolden } from './runner';
import { stampProblems } from './stamp';

/** Replays every stored golden and checks its stamp; also fails a recipe nobody recorded, or the reverse. */
export function checkGoldens(runner: GoldenRunner, root: string): number {
  const approved = approvals(root, runner.game, 'rules');
  const named = new Set(runner.names());
  const found = readGoldens(runner);
  const problems = new Map<string, string[]>();
  for (const name of named)
    if (!found.has(name)) problems.set(name, ['missing: run golden:record']);
  for (const [name, golden] of found) {
    const issues = named.has(name)
      ? [
          ...runner.replayProblems(golden),
          ...stampProblems(
            runner.game,
            golden.header,
            golden.summary,
            approved,
          ),
        ]
      : ['no recipe'];
    if (issues.length > 0) problems.set(name, issues);
  }
  for (const [name, issues] of problems)
    process.stderr.write(`FAIL ${name}\n  ${issues.join('\n  ')}\n`);
  const total = new Set([...named, ...found.keys()]).size;
  const title = runner.game.charAt(0).toUpperCase() + runner.game.slice(1);
  process.stdout.write(
    `${total - problems.size}/${total} ${title} goldens replay unchanged\n`,
  );
  return problems.size > 0 ? 1 : 0;
}

/**
 * Why `record` may not rewrite the stored goldens: some hold another rules
 * value (an outcome change re-records through golden:update), or some no
 * longer replay. Null when it may.
 */
export function recordRefusal(
  runner: GoldenRunner,
  stored: ReadonlyMap<string, StoredGolden>,
): string | null {
  const names = (keep: (golden: StoredGolden) => boolean) =>
    [...stored].filter(([, golden]) => keep(golden)).map(([name]) => name);
  const other = names((golden) => golden.header.rules !== runner.rules);
  if (other.length > 0)
    return `[AGENT FIX]: ${other.join(', ')} hold rules other than ${runner.rules}. An outcome change re-records through \`pnpm golden:update --game ${runner.game} --reason "<why>"\`, which holds the bump to tooling/gates/approved-rules.json.`;
  const drifted = names((golden) => runner.replayProblems(golden).length > 0);
  if (drifted.length > 0)
    return `[AGENT FIX]: ${drifted.join(', ')} no longer replay at rules ${runner.rules}. Re-record only for an intended outcome change: bump the rules value, then \`pnpm golden:update\`.`;
  return null;
}

/** Carries the stamp of each stored golden at `rules` over to its re-recording. */
export function keepStamps(
  fresh: ReadonlyMap<string, StoredGolden>,
  stored: ReadonlyMap<string, StoredGolden>,
  rules: number,
): void {
  for (const [name, golden] of fresh) {
    const update = stored.get(name)?.header.update;
    if (update !== undefined && update.rules === rules)
      golden.header.update = update;
  }
}
