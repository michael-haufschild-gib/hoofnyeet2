/**
 * Plain-data types shared by every layer: JSON values, deep read-only views
 * of sim state, and results that carry their failure as a value.
 */

/**
 * A JSON value: what options, actions, logs and saves are made of. Object
 * keys may be absent (undefined); canonical JSON and stateHash skip them.
 */
export type Json =
  | null
  | boolean
  | number
  | string
  | readonly Json[]
  | { readonly [key: string]: Json | undefined };

/**
 * `T` with every property and array element read-only, all the way down.
 * The host hands presenters and UI this view of sim state, so only the sim's
 * own step can change it. Functions pass through unchanged.
 */
export type DeepReadonly<T> = T extends (...args: never[]) => unknown
  ? T
  : T extends object
    ? { readonly [K in keyof T]: DeepReadonly<T[K]> }
    : T;

/**
 * The outcome of work that can fail in a way the caller must handle: the
 * value, or the error as data. Branch on `ok`; nothing is thrown.
 */
export type Result<T, E> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

/** A successful Result holding `value`. */
export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

/** A failed Result holding `error`. */
export function err<E>(error: E): Result<never, E> {
  return { ok: false, error };
}
