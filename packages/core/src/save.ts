/**
 * Save schemas (design §3.9): how a game's save is stored under one key,
 * versioned, upgraded from older versions and read from the keys older
 * builds wrote. decodeSave and encodeSave are pure; @kiln/platform's
 * openStore reads and writes the text through a KvPort.
 */

import { err, ok, type Result } from './json.ts';

/** A key an older build wrote its save under, read when the current key holds nothing. */
export interface LegacySave {
  readonly key: string;
  /** Turns the text stored there into version 1 data; the migrations and parse do the rest. */
  toV1(raw: string): unknown;
}

/**
 * How a game's save of type `T` is stored. The text under `key` is the
 * envelope encodeSave writes: `{"version": n, "data": ...}`.
 */
export interface SaveSchema<T> {
  /** The storage key, such as 'kiln:fury:save'. */
  readonly key: string;
  /** The version written now: a whole number, 1 or more. */
  readonly version: number;
  /** Reject non-record data before tolerant migrations or parsing can discard a damaged campaign. */
  readonly dataShape?: 'object';
  /** A first-time player's save. */
  fresh(): T;
  /**
   * Rebuilds a current-version save from untrusted data, keeping what
   * validates and taking the rest from fresh(). Tolerant: it never throws.
   */
  parse(raw: unknown): T;
  /**
   * migrate[n] turns version n data into version n + 1 data, for every n
   * from 1 to version - 1. Like parse, a migration takes untrusted data.
   */
  readonly migrate: Readonly<Record<number, (prev: unknown) => unknown>>;
  /** Keys older builds wrote, the newest first: read, never written. */
  readonly legacy?: readonly LegacySave[];
}

/**
 * Why decodeSave fell back to a fresh save: 'empty' (nothing stored under
 * the key or any legacy key), 'corrupt' (the text is not an envelope, or its
 * data broke a migration, toV1 or parse) or 'newer' (an envelope from a
 * newer build: never write over it).
 */
export type FreshReason = 'empty' | 'corrupt' | 'newer';

/**
 * The save decodeSave found and where it came from: the key at the current
 * version, the key at an older version, a legacy key, or nothing usable.
 * Write a 'migrated' or 'legacy' save back under the schema's key, and a
 * fresh one only once the player has progress to keep.
 */
export type DecodedSave<T> =
  | { readonly from: 'current'; readonly value: T }
  | { readonly from: 'migrated'; readonly value: T; readonly version: number }
  | { readonly from: 'legacy'; readonly value: T; readonly key: string }
  | {
      readonly from: 'fresh';
      readonly value: T;
      readonly why: FreshReason;
      /** What made the stored text unusable; empty for 'empty'. */
      readonly detail: string;
    };

/** Why a decode failed. */
interface Failure {
  readonly why: FreshReason;
  readonly detail: string;
}

/** Data found under the key, at the version it was stored at. */
interface Stored {
  readonly data: unknown;
  readonly version: number;
}

/** The message of anything thrown, even a value String() cannot convert. */
function messageOf(error: unknown): string {
  try {
    return error instanceof Error ? String(error.message) : String(error);
  } catch {
    return tagOf(error);
  }
}

/**
 * Object.prototype.toString's tag for `value`, such as '[object Object]'
 * for an object with no prototype, or its typeof for a revoked Proxy, which
 * throws even there.
 */
function tagOf(value: unknown): string {
  try {
    return Object.prototype.toString.call(value);
  } catch {
    return `a thrown ${typeof value}`;
  }
}

/** What keeps `schema` from decoding every version it claims: its key and version. */
function versionProblems(schema: SaveSchema<unknown>): string[] {
  const problems: string[] = [];
  if (schema.key === '') problems.push('has an empty key');
  if (!Number.isSafeInteger(schema.version) || schema.version < 1)
    problems.push(`has version ${schema.version}, not a whole number from 1`);
  for (let from = 1; from < schema.version; from += 1)
    if (typeof schema.migrate[from] !== 'function')
      problems.push(`has no migrate[${from}] (version ${from} to ${from + 1})`);
  return problems;
}

/** Legacy keys that are empty or the schema's own key. */
function legacyProblems(schema: SaveSchema<unknown>): string[] {
  return (schema.legacy ?? [])
    .filter((old) => old.key === schema.key || old.key === '')
    .map((old) => `lists legacy key ${JSON.stringify(old.key)}`);
}

/** Throws an [AGENT FIX] RangeError when `schema` cannot decode every version it claims. */
function checkSchema(schema: SaveSchema<unknown>): void {
  const problems = [...versionProblems(schema), ...legacyProblems(schema)];
  if (problems.length > 0)
    throw new RangeError(
      `[AGENT FIX]: SaveSchema ${JSON.stringify(schema.key)} ${problems.join('; ')}. Name the key after the game, number versions from 1, add a migrate[n] for every older version, and list as legacy only other, older keys.`,
    );
}

/** What `fn` returns, or a 'corrupt' failure naming `what` when it throws. */
function attempt<V>(what: string, fn: () => V): Result<V, Failure> {
  try {
    return ok(fn());
  } catch (error) {
    return err({
      why: 'corrupt',
      detail: `${what} threw: ${messageOf(error)}`,
    });
  }
}

/** A 'corrupt' failure with `detail`. */
function corrupt(detail: string): Result<never, Failure> {
  return err({ why: 'corrupt', detail });
}

/** The data and version inside envelope text, or why there are none. */
function unwrap(text: string, current: number): Result<Stored, Failure> {
  const parsed = attempt('JSON.parse', (): unknown => JSON.parse(text));
  if (!parsed.ok) return parsed;
  const envelope = parsed.value;
  if (
    typeof envelope !== 'object' ||
    envelope === null ||
    !('data' in envelope)
  )
    return corrupt('the stored JSON is not a {version, data} envelope');
  const version: unknown = Reflect.get(envelope, 'version');
  if (
    typeof version !== 'number' ||
    !Number.isSafeInteger(version) ||
    version < 1
  )
    return corrupt(`the envelope's version is ${String(version)}`);
  if (version > current)
    return err({
      why: 'newer',
      detail: `version ${version} is newer than ${current}`,
    });
  return ok({ data: Reflect.get(envelope, 'data'), version });
}

/** `data` at `version`, migrated to the schema's version and parsed. */
function upgrade<T>(
  schema: SaveSchema<T>,
  data: unknown,
  version: number,
): Result<T, Failure> {
  if (
    schema.dataShape === 'object' &&
    (typeof data !== 'object' || data === null || Array.isArray(data))
  )
    return corrupt(`version ${version} requires an object as its save data`);
  let current = data;
  for (let from = version; from < schema.version; from += 1) {
    const step = schema.migrate[from];
    const prev = current;
    const next = attempt(`migrate[${from}]`, () => step?.(prev));
    if (!next.ok) return next;
    current = next.value;
  }
  const last = current;
  return attempt('parse', () => schema.parse(last));
}

/** A fresh save, and why the stored one could not be used. */
function fresh<T>(schema: SaveSchema<T>, failure: Failure): DecodedSave<T> {
  return {
    from: 'fresh',
    value: schema.fresh(),
    why: failure.why,
    detail: failure.detail,
  };
}

/** The save in the text stored under the schema's key. */
function fromKey<T>(schema: SaveSchema<T>, text: string): DecodedSave<T> {
  const stored = unwrap(text, schema.version);
  if (!stored.ok) return fresh(schema, stored.error);
  const { data, version } = stored.value;
  const value = upgrade(schema, data, version);
  if (!value.ok) return fresh(schema, value.error);
  return version === schema.version
    ? { from: 'current', value: value.value }
    : { from: 'migrated', value: value.value, version };
}

/** The save in the first legacy key holding text, or a fresh 'empty' one. */
function fromLegacy<T>(
  schema: SaveSchema<T>,
  read: (key: string) => string | null,
): DecodedSave<T> {
  for (const old of schema.legacy ?? []) {
    const raw = read(old.key);
    if (raw === null) continue;
    const v1 = attempt(`toV1 of ${old.key}`, () => old.toV1(raw));
    const value = v1.ok ? upgrade(schema, v1.value, 1) : v1;
    if (!value.ok) return fresh(schema, value.error);
    return { from: 'legacy', value: value.value, key: old.key };
  }
  return fresh(schema, { why: 'empty', detail: '' });
}

/**
 * Reads the save of `schema` through `read` (KvPort.get): the schema's key,
 * and only when it holds nothing, the legacy keys in order, the first
 * holding text deciding. Stored data is migrated to the schema's version
 * and parsed. Never throws for any stored text: unusable text yields fresh()
 * with the reason. Only a schema that cannot decode its own versions (an
 * empty key, a version that is not a whole number from 1, a missing
 * migration, a legacy key that is empty or equals the key) throws an
 * [AGENT FIX] RangeError, the same for every input.
 */
export function decodeSave<T>(
  schema: SaveSchema<T>,
  read: (key: string) => string | null,
): DecodedSave<T> {
  checkSchema(schema);
  const text = read(schema.key);
  return text === null ? fromLegacy(schema, read) : fromKey(schema, text);
}

/**
 * The envelope text to store under the schema's key for `value`, which
 * decodeSave reads back as 'current'. Throws as decodeSave does for a
 * schema that cannot decode its own versions.
 */
export function encodeSave<T>(schema: SaveSchema<T>, value: T): string {
  checkSchema(schema);
  return JSON.stringify({ version: schema.version, data: value });
}
