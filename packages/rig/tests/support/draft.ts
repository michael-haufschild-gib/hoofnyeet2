/**
 * Broken variants of a valid rig for the validator tests: a deep, writable
 * copy to edit, and the errors compileRig reports for each variant.
 */

import { compileRig, type RigDef, type RigError } from '../../src/index.ts';
import { MINI, MINI_FRAMES } from '../fixtures/mini.ts';

/** `T` with every field and list writable, all the way down. */
export type Draft<T> = T extends object
  ? { -readonly [K in keyof T]: Draft<T[K]> }
  : T;

/** MINI after `edit` has changed a writable copy of it. */
export function variant(
  edit: (d: Draft<RigDef>) => void,
  base: RigDef = MINI,
): RigDef {
  const d: Draft<RigDef> = JSON.parse(JSON.stringify(base));
  edit(d);
  return d;
}

/** `value`, or a thrown error naming what the fixture lacks. */
export function present<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`the fixture has no ${what}`);
  return value;
}

/** What compileRig reports for each named definition, [] for one that compiles. */
export function errorsByCase(
  cases: Readonly<Record<string, RigDef>>,
  frames: ReadonlySet<string> = MINI_FRAMES,
): Record<string, readonly RigError[]> {
  return Object.fromEntries(
    Object.entries(cases).map(([name, def]) => {
      const compiled = compileRig(def, frames);
      return [name, compiled.ok ? [] : compiled.error];
    }),
  );
}
