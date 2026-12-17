/**
 * The representation check of golden:update --representation: a change to
 * how state or events are shaped, at the same rules, keeps every summary and
 * every golden's per-tick event types, once a declared map renames or drops
 * the event types it changed.
 */

import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** A golden's events as [tick, type], in order. */
export type EventTypes = readonly (readonly [tick: number, type: string])[];

/** How old event types map onto new ones: renamed first, then dropped on both sides. */
export interface RepresentationMap {
  readonly rename: Readonly<Record<string, string>>;
  readonly ignore: readonly string[];
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every((item) => typeof item === 'string')
  );
}

/** Reads a map file ({"rename": {old: new}, "ignore": [type]}); throws [AGENT FIX] on another shape. */
export function readRepresentationMap(path: string): RepresentationMap {
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  const rename: unknown =
    typeof parsed === 'object' && parsed !== null
      ? (Reflect.get(parsed, 'rename') ?? {})
      : null;
  const ignore: unknown =
    typeof parsed === 'object' && parsed !== null
      ? (Reflect.get(parsed, 'ignore') ?? [])
      : null;
  if (
    !isStringRecord(rename) ||
    !Array.isArray(ignore) ||
    !ignore.every((item) => typeof item === 'string')
  )
    throw new Error(
      `[AGENT FIX]: ${path} must be {"rename": {"<old type>": "<new type>"}, "ignore": ["<type>"]}; both keys are optional.`,
    );
  return { rename, ignore };
}

/**
 * The first tick where `after` parts from `before` once the map is applied
 * (before's types renamed, then the ignored types dropped from both), or
 * null when they agree.
 */
export function eventTypeDrift(
  before: EventTypes,
  after: EventTypes,
  map: RepresentationMap,
): number | null {
  const kept = (list: EventTypes) =>
    list.filter(([, type]) => !map.ignore.includes(type));
  const was = kept(
    before.map(([tick, type]): [number, string] => [
      tick,
      map.rename[type] ?? type,
    ]),
  );
  const now = kept(after);
  for (let i = 0; i < Math.max(was.length, now.length); i += 1) {
    const a = was[i];
    const b = now[i];
    if (a === undefined || b === undefined || a[0] !== b[0] || a[1] !== b[1])
      return Math.min(
        a?.[0] ?? Number.MAX_SAFE_INTEGER,
        b?.[0] ?? Number.MAX_SAFE_INTEGER,
      );
  }
  return null;
}

/** Prints {name: EventTypes} for the goldens of the runner at `path`, replayed by its own code. */
function replayer(path: string): string {
  return [
    `import { runner } from './${path}';`,
    "import { readGoldens } from './tooling/golden/runner.ts';",
    'const out = {};',
    'for (const [name, golden] of readGoldens(runner)) out[name] = runner.eventTypes(golden);',
    'process.stdout.write(JSON.stringify(out));',
  ].join('\n');
}

/**
 * Each committed golden's events as [tick, type], as the code at HEAD plays
 * them: package.json (for its module type), the runner at `path`,
 * tooling/golden and `paths` are taken from
 * HEAD with `git archive` (read-only) into a temporary folder and replayed
 * there, so the working tree's new code does not decide what the old run
 * did.
 */
export function eventTypesAtHead(
  root: string,
  path: string,
  paths: readonly string[],
): Map<string, EventTypes> {
  const scratch = mkdtempSync(join(tmpdir(), 'kiln-golden-head-'));
  try {
    const taken = ['package.json', path, 'tooling/golden', ...paths];
    const archive = spawnSync(
      'git',
      ['archive', '--format=tar', 'HEAD', ...taken],
      {
        cwd: root,
        maxBuffer: 1 << 30,
      },
    );
    if (archive.status !== 0)
      throw new Error(`git archive HEAD failed: ${archive.stderr.toString()}`);
    const unpack = spawnSync('tar', ['-x', '-C', scratch], {
      input: archive.stdout,
    });
    if (unpack.status !== 0)
      throw new Error(`tar -x failed: ${unpack.stderr.toString()}`);
    writeFileSync(join(scratch, 'replay-event-types.ts'), replayer(path));
    const tsx = import.meta.resolve('tsx');
    const run = spawnSync(
      process.execPath,
      ['--import', tsx, 'replay-event-types.ts'],
      {
        cwd: scratch,
        encoding: 'utf8',
        maxBuffer: 1 << 30,
      },
    );
    if (run.status !== 0)
      throw new Error(`replaying the goldens at HEAD failed: ${run.stderr}`);
    const parsed: Record<string, [number, string][]> = JSON.parse(run.stdout);
    return new Map(Object.entries(parsed));
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
