/**
 * World options checked before any WebAssembly is touched, and the collision
 * layers turned into Rapier InteractionGroups.
 */

import type { WorldOptions } from './types.ts';

/**
 * The most collision layers a world takes: an InteractionGroups value holds
 * 16 membership bits and 16 filter bits.
 */
export const MAX_LAYERS = 16;

/** An options problem, worded for whoever wrote the call. */
function bad(problem: string): RangeError {
  return new RangeError(`[AGENT FIX]: @kiln/physics world: ${problem}.`);
}

/** Throws unless n is a finite number above 0. */
export function positive(n: number, what: string): void {
  if (!(Number.isFinite(n) && n > 0))
    throw bad(`${what} must be a finite number above 0, not ${n}`);
}

/** Throws unless every number is finite. */
export function finite(what: string, ...values: readonly number[]): void {
  for (const n of values)
    if (!Number.isFinite(n)) throw bad(`${what} must be finite, not ${n}`);
}

/** Throws a RangeError naming the first option a world cannot run with. */
export function checkOptions<L extends string>(o: WorldOptions<L>): void {
  positive(o.hz, 'hz');
  positive(o.unitsPerMetre, 'unitsPerMetre');
  finite('gravity', o.gravity[0], o.gravity[1]);
  if (!(Number.isInteger(o.maxBodies) && o.maxBodies > 0))
    throw bad(`maxBodies must be a whole number above 0, not ${o.maxBodies}`);
}

/** The names each layer lists, checked against the layer names. */
function listsOf(
  layers: Readonly<Record<string, readonly string[]>>,
  names: readonly string[],
): [string, readonly string[]][] {
  return names.map((name) => {
    const list = layers[name];
    if (!Array.isArray(list))
      throw bad(`layer ${name} must list the layers it collides with`);
    const unknown = list.find((other) => !names.includes(other));
    if (unknown !== undefined)
      throw bad(
        `layer ${name} lists ${unknown}, which is not a layer; the layers are ${names.join(', ')}`,
      );
    return [name, list];
  });
}

/**
 * The InteractionGroups of each layer: membership bit i for the i-th name,
 * filter bits for every layer it collides with either way. Throws for no
 * layers, more than MAX_LAYERS, or a list naming an unknown layer.
 */
export function layerGroups(
  layers: Readonly<Record<string, readonly string[]>>,
): ReadonlyMap<string, number> {
  const names = Object.keys(layers);
  if (names.length === 0 || names.length > MAX_LAYERS)
    throw bad(
      `a world has 1 to ${MAX_LAYERS} layers (Rapier's InteractionGroups hold 16 bits), not ${names.length}; merge layers that collide alike`,
    );
  const filters = new Map(names.map((name) => [name, 0]));
  const bit = (name: string) => 1 << names.indexOf(name);
  for (const [name, list] of listsOf(layers, names))
    for (const other of list) {
      filters.set(name, (filters.get(name) ?? 0) | bit(other));
      filters.set(other, (filters.get(other) ?? 0) | bit(name));
    }
  return new Map(
    names.map((name) => [
      name,
      ((bit(name) << 16) | (filters.get(name) ?? 0)) >>> 0,
    ]),
  );
}

/**
 * The maxBodies for a device: 64 on desktop, 32 on mobile, halved at render
 * tier 3. Spawn caps bound the cost instead of a per-frame step cap, which
 * would make the pixels depend on the display rate.
 */
export function bodyBudget(
  device: 'mobile' | 'desktop',
  tier: 0 | 1 | 2 | 3,
): number {
  const base = device === 'mobile' ? 32 : 64;
  return tier === 3 ? base / 2 : base;
}
