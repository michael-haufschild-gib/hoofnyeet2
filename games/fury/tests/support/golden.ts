import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import {
  CHECK_EVERY,
  type InputLog,
  replay,
  type ReplayResult,
} from '../../../../packages/core/src/index';
import type { Golden } from '../../../../packages/testkit/src/index';
import { type FuryAction, furySim } from '../../src/sim/def';
import type { FuryOptions } from '../../src/sim/fresh';
import type { FuryEvent, FuryState } from '../../src/sim/types/types';

/**
 * Fury's golden kit, as games/fury/scripts/fury-golden.mjs runs it. Goldens
 * replay through @kiln/core#replay with games/fury/src/sim/def.ts#furySim.
 * The canonical JSON and hash below are a second, independent spelling of
 * design section 3.1 that the determinism vectors
 * (games/fury/tests/fixtures/hash-vectors.json) are generated from, so
 * @kiln/core is held to code it does not share. At run time it loads
 * @kiln/core by relative path and nothing of @kiln/testkit, because
 * golden:update --representation replays the committed copy from a git
 * archive without node_modules.
 */

/** How stateHash treats ±Infinity: refuse it, or write it as "∞" / "-∞". */
type NonFinite = 'throw' | 'legacy';

/** Sim steps per second. */
export const HZ = furySim.hz;

/** Raised for a value canonical JSON cannot represent; path is JSONPath-like. */
export class StateShapeError extends Error {
  readonly path: string;
  constructor(path: string, what: string) {
    super(
      `[AGENT FIX]: ${path} holds ${what}; sim state must be plain JSON data ` +
        '(objects, arrays, finite numbers, strings, booleans, null).',
    );
    this.name = 'StateShapeError';
    this.path = path;
  }
}

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

function keyPath(path: string, key: string) {
  return IDENTIFIER.test(key)
    ? path + '.' + key
    : path + '[' + JSON.stringify(key) + ']';
}

function canonNumber(n: number, path: string, mode: NonFinite) {
  if (Number.isFinite(n)) return Object.is(n, -0) ? '0' : String(n);
  if (mode === 'legacy' && !Number.isNaN(n)) return n > 0 ? '"∞"' : '"-∞"';
  throw new StateShapeError(path, String(n));
}

function canonArray(list: unknown[], path: string, mode: NonFinite) {
  const parts: string[] = [];
  for (let i = 0; i < list.length; i += 1) {
    const item: unknown = list[i];
    const at = path + '[' + i + ']';
    if (!(i in list) || item === undefined)
      throw new StateShapeError(at, 'undefined');
    parts.push(canon(item, at, mode));
  }
  return '[' + parts.join(',') + ']';
}

function canonObject(value: object, path: string, mode: NonFinite) {
  const proto: unknown = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null)
    throw new StateShapeError(path, 'a ' + value.constructor.name);
  const parts: string[] = [];
  for (const key of Object.keys(value).sort()) {
    const item: unknown = Reflect.get(value, key);
    if (item === undefined) continue;
    const at = keyPath(path, key);
    parts.push(JSON.stringify(key) + ':' + canon(item, at, mode));
  }
  return '{' + parts.join(',') + '}';
}

function canon(value: unknown, path: string, mode: NonFinite): string {
  if (value === null) return 'null';
  if (typeof value === 'number') return canonNumber(value, path, mode);
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (Array.isArray(value)) return canonArray(value, path, mode);
  if (typeof value === 'object') return canonObject(value, path, mode);
  const what = value === undefined ? 'undefined' : 'a ' + typeof value;
  throw new StateShapeError(path, what);
}

/**
 * Canonical JSON: keys sorted by UTF-16 code units, undefined-valued keys
 * skipped, -0 written as 0. Throws StateShapeError (root path `$`) on Map,
 * Set, class instances, functions, undefined array items, NaN and, unless
 * mode is 'legacy', ±Infinity.
 */
export function canonicalJson(value: unknown, mode: NonFinite = 'throw') {
  return canon(value, '$', mode);
}

/** FNV-1a 32 over UTF-16 code units (not bytes), as a uint32. */
export function fnv1a(text: string, basis = 2166136261) {
  let h = basis;
  for (let i = 0; i < text.length; i += 1)
    h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

const hex8 = (n: number) => n.toString(16).padStart(8, '0');

/**
 * hex8(h1) + hex8(h2) of canonicalJson(value): h1 is fnv1a from the standard
 * basis, h2 is fnv1a from basis h1 ^ 0x9e3779b9.
 */
export function stateHash(value: unknown, o: { nonFinite?: NonFinite } = {}) {
  const text = canonicalJson(value, o.nonFinite ?? 'throw');
  const h1 = fnv1a(text);
  return hex8(h1) + hex8(fnv1a(text, (h1 ^ 0x9e3779b9) >>> 0));
}

/** A golden on disk: the log, the bot that played it, and its summary. */
export interface FuryGolden extends Golden<FuryAction, FuryOptions> {
  readonly bot: Readonly<Record<string, string | number | null>>;
}

/** Replays a log through furySim; the runner's eventTypes and the tests read it. */
export function replayFury(
  log: InputLog<FuryAction, FuryOptions>,
): ReplayResult<FuryState, FuryEvent> {
  return replay(furySim, log);
}

const FIX =
  '[AGENT FIX]: an unintended drift is a determinism bug: find its first bad tick with divergence(furySim, furySim, log) from @kiln/testkit and fix it there. ' +
  'An intended outcome change goes alone in its commit: bump RULES in games/fury/src/sim/tuning.ts to the next value in tooling/gates/approved-rules.json, ' +
  'then `pnpm golden:update --game fury --reason "<why>"`. Never edit a golden by hand.';

/** Replays a golden; returns what disagrees with it, empty when nothing does. */
export function checkFuryGolden(golden: FuryGolden): string[] {
  const { header } = golden;
  if (header.format !== 1 || header.game !== furySim.id || header.hz !== HZ)
    return [`not a Fury InputLog format 1 at ${HZ} Hz`];
  const problems: string[] = [];
  if (header.rules !== furySim.rules)
    problems.push(
      `recorded at rules ${header.rules}; RULES is ${furySim.rules}`,
    );
  const { mismatch, summary } = replay(furySim, golden);
  const last = Math.floor(golden.end / CHECK_EVERY) * CHECK_EVERY;
  if (mismatch?.kind === 'checks')
    problems.push(
      `checks are not at ticks 0, ${CHECK_EVERY}, ..., ${last}: ` +
        `first difference at tick ${mismatch.tick}`,
    );
  else if (mismatch)
    problems.push(`${mismatch.kind} drifts at tick ${mismatch.tick}`);
  if (!isDeepStrictEqual(summary, golden.summary))
    problems.push(
      `summary ${JSON.stringify(summary)}, golden ${JSON.stringify(golden.summary)}`,
    );
  return problems.length ? [...problems, FIX] : [];
}

const TAGS: Record<string, () => unknown> = {
  undefined: () => undefined,
  '-0': () => -0,
  Infinity: () => Infinity,
  '-Infinity': () => -Infinity,
  NaN: () => NaN,
  Map: () => new Map(),
  Set: () => new Set(),
  Date: () => new Date(0),
  function: () => () => 0,
  hole: () => undefined,
};

function tagOf(value: unknown) {
  if (value === null || typeof value !== 'object' || Array.isArray(value))
    return null;
  const tag: unknown = Reflect.get(value, '$');
  return typeof tag === 'string' && Object.keys(value).length === 1
    ? tag
    : null;
}

/**
 * Decodes a hash-vector input: an object `{"$": tag}` stands for a value JSON
 * cannot hold (a key of TAGS); `{"$": "hole"}` in an array leaves a hole.
 */
export function decodeVector(value: unknown): unknown {
  const tag = tagOf(value);
  if (tag !== null) {
    const make = TAGS[tag];
    if (!make) throw new Error('unknown vector tag ' + tag);
    return make();
  }
  if (Array.isArray(value)) {
    const list: unknown[] = [];
    list.length = value.length;
    value.forEach((item, i) => {
      if (tagOf(item) !== 'hole') list[i] = decodeVector(item);
    });
    return list;
  }
  if (value === null || typeof value !== 'object') return value;
  const entries = Object.entries(value).map(([k, v]) => [k, decodeVector(v)]);
  return Object.fromEntries(entries);
}

/**
 * Writes `value` as JSON formatted the way `oxfmt` leaves it, so a generated
 * file passes the format check without a second pass.
 */
export async function writeGenerated(path: string, value: unknown) {
  const { format } = await import('oxfmt');
  const rc = new URL('../../../../.oxfmtrc.json', import.meta.url);
  const { singleQuote, printWidth } = JSON.parse(await readFile(rc, 'utf8'));
  const out = await format(path, JSON.stringify(value) + '\n', {
    singleQuote,
    printWidth,
  });
  if (out.errors.length) throw new Error(out.errors[0]?.message);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, out.code);
}
