import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { FuryOptions } from '../../lib/fury/fresh';
import {
  choosePerk,
  createFury,
  rerollPerks,
  stepFury,
  tapFury,
} from '../../lib/fury/sim';
import { RULES, STEP } from '../../lib/fury/tuning';
import type { FuryEvent, FuryState } from '../../lib/fury/types';

/**
 * Interim golden kit for Fury: the §3.1 stateHash and InputLog format 1,
 * replayed through the sim as it stands. @kiln/core must hash the vectors in
 * tests/fixtures/hash-vectors.json identically; replayFury goes once Fury has
 * a SimDef.
 */

/** A logged input: tap left, tap right, take the offered perk at `pick`, reroll. */
export type FuryAction = 'L' | 'R' | { pick: number } | 'X';

/** How stateHash treats ±Infinity: refuse it, or write it as "∞" / "-∞". */
export type NonFinite = 'throw' | 'legacy';

/**
 * A replayable run. An input's tick is the step that applies it, before that
 * step advances. Checks are taken at tick 0 right after create and after
 * every CHECK_EVERY-th step: [tick, stateHash(state), eventHash(window)],
 * where the window holds the [tick, event] pairs raised in (previous check,
 * tick] and tick 0's window holds create's events.
 */
export interface InputLog<A> {
  header: {
    format: 1;
    game: string;
    rules: number;
    hz: number;
    options: FuryOptions;
    /** Informational only; replay never reads it. */
    engine: Record<string, string>;
  };
  inputs: [tick: number, action: A][];
  end: number;
  checks: [tick: number, state: string, events: string][];
}

type Inputs = InputLog<FuryAction>['inputs'];
type Checks = InputLog<FuryAction>['checks'];

/** Sim steps per second. */
export const HZ = Math.round(1 / STEP);

/** Ticks between two checks. */
export const CHECK_EVERY = 120;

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

/** Hash of an event window; the same algorithm as stateHash. */
export function eventHash(
  events: unknown[],
  o: { nonFinite?: NonFinite } = {},
) {
  return stateHash(events, o);
}

/** Fury still keeps Infinity in state (overtime mend), so it hashes 'legacy'. */
const FURY_HASH = { nonFinite: 'legacy' } as const;

/**
 * What a Fury run amounts to: levels cleared (phase 'clear' events), final
 * score and coins, deaths in this log, the last tick, and for each cleared
 * level the sim seconds from its start (tick 0 or its 'intro') to its clear.
 */
export interface FurySummary {
  stops: number;
  score: number;
  deaths: number;
  coins: number;
  end: number;
  levelSeconds: number[];
}

/** Folds a run's events into its summary. */
export function summarizeFury(
  s: FuryState,
  events: [tick: number, ev: FuryEvent][],
): FurySummary {
  const levelSeconds: number[] = [];
  let start = 0;
  let deaths = 0;
  for (const [tick, ev] of events) {
    if (ev.type === 'dead') deaths += 1;
    if (ev.type !== 'phase') continue;
    if (ev.phase === 'intro') start = tick;
    if (ev.phase === 'clear') levelSeconds.push((tick - start) / HZ);
  }
  return {
    stops: levelSeconds.length,
    score: s.tally.score,
    deaths,
    coins: s.tally.coins,
    end: s.step,
    levelSeconds,
  };
}

/** Applies one logged action the way the page's controls would. */
export function applyFury(s: FuryState, action: FuryAction) {
  if (action === 'L') tapFury(s, -1);
  else if (action === 'R') tapFury(s, 1);
  else if (action === 'X') rerollPerks(s);
  else choosePerk(s, action.pick);
}

/**
 * Where a replay first parted from its log. state, events: the hashes differ
 * at tick. checks: the log lacks the check the replay takes at tick, or holds
 * one the replay does not take.
 */
export interface Mismatch {
  tick: number;
  kind: 'state' | 'events' | 'checks';
}

/** The outcome of replaying a log. */
export interface FuryReplay {
  state: FuryState;
  events: [tick: number, ev: FuryEvent][];
  checks: Checks;
  summary: FurySummary;
  /**
   * First check that differs from log.checks; null when all agree. A log
   * replayed for its state alone (checks: []) gets kind 'checks' at tick 0.
   */
  mismatch: Mismatch | null;
}

function firstMismatch(want: Checks, got: Checks): Mismatch | null {
  for (let i = 0; i < want.length || i < got.length; i += 1) {
    const [w, g] = [want[i], got[i]];
    if (!w || !g || w[0] !== g[0]) {
      const tick = Math.min(w?.[0] ?? Infinity, g?.[0] ?? Infinity);
      return { tick, kind: 'checks' };
    }
    if (w[1] !== g[1]) return { tick: g[0], kind: 'state' };
    if (w[2] !== g[2]) return { tick: g[0], kind: 'events' };
  }
  return null;
}

/** Applies the inputs due at `tick`, from index `from`; returns the next index. */
function applyDue(s: FuryState, inputs: Inputs, from: number, tick: number) {
  let i = from;
  for (let input = inputs[i]; input && input[0] <= tick; input = inputs[i]) {
    if (input[0] < tick)
      throw new Error(`input ${i} at tick ${input[0]} is out of order`);
    applyFury(s, input[1]);
    i += 1;
  }
  return i;
}

/**
 * Each tick's actions, then stepFury, from tick 1 to log.end; the checks
 * taken on the way are compared with log.checks.
 */
export function replayFury(log: InputLog<FuryAction>): FuryReplay {
  const s = createFury(log.header.options);
  const events: FuryReplay['events'] = [];
  const checks: Checks = [];
  let window: [number, FuryEvent][] = s.events.splice(0).map((ev) => [0, ev]);
  let next = 0;
  for (let tick = 0; tick <= log.end; tick += 1) {
    if (tick > 0) {
      next = applyDue(s, log.inputs, next, tick);
      stepFury(s);
      for (const ev of s.events.splice(0)) window.push([tick, ev]);
    }
    if (tick % CHECK_EVERY !== 0) continue;
    checks.push([tick, stateHash(s, FURY_HASH), eventHash(window, FURY_HASH)]);
    events.push(...window);
    window = [];
  }
  if (next < log.inputs.length)
    throw new Error(
      `${log.inputs.length - next} inputs lie past end ${log.end}`,
    );
  events.push(...window);
  const summary = summarizeFury(s, events);
  const mismatch = firstMismatch(log.checks, checks);
  return { state: s, events, checks, summary, mismatch };
}

/** A golden on disk: the log, the bot that played it, and its summary. */
export interface FuryGolden extends InputLog<FuryAction> {
  bot: Record<string, string | number | null>;
  summary: FurySummary;
}

const FIX =
  '[AGENT FIX]: an unintended drift is a determinism bug; bisect to that tick. ' +
  'An intended outcome change goes alone in its commit, with RULES in ' +
  'lib/fury/tuning.ts bumped, then `pnpm golden:record`. Never edit a golden by hand.';

/** Replays a golden; returns what disagrees with it, empty when nothing does. */
export function checkFuryGolden(golden: FuryGolden): string[] {
  const { header } = golden;
  if (header.format !== 1 || header.game !== 'fury' || header.hz !== HZ)
    return [`not a Fury InputLog format 1 at ${HZ} Hz`];
  const problems: string[] = [];
  if (header.rules !== RULES)
    problems.push(`recorded at rules ${header.rules}; RULES is ${RULES}`);
  const { mismatch, summary } = replayFury(golden);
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
  const rc = new URL('../../.oxfmtrc.json', import.meta.url);
  const { singleQuote, printWidth } = JSON.parse(await readFile(rc, 'utf8'));
  const out = await format(path, JSON.stringify(value) + '\n', {
    singleQuote,
    printWidth,
  });
  if (out.errors.length) throw new Error(out.errors[0]?.message);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, out.code);
}
