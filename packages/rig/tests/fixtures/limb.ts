/**
 * A two-bone limb for IK tests: 'upper' and 'lower' hang from 'base', the
 * frame the chain is solved in, and 'aim' is the target bone. 'reach'
 * bends the pair and 'point' turns 'upper' alone; every part can be
 * placed, scaled, sheared or mirrored.
 */

import {
  type BoneDef,
  compileRig,
  type Pose,
  type Rig,
  type RigDef,
  WORLD_OFFSET,
} from '../../src/index.ts';

/** A bone's placement in its parent's axes. */
export interface Placement {
  readonly x?: number;
  readonly y?: number;
  readonly rotation?: number;
  readonly scaleX?: number;
  readonly scaleY?: number;
  readonly shearX?: number;
}

/** How to build a limb: the frame, each bone, the bend and the rig's mixes. */
export interface LimbOptions {
  readonly base?: Placement;
  readonly upper?: Placement & { readonly length?: number };
  readonly lower?: Placement & { readonly length?: number };
  readonly aimParent?: 'root' | 'base';
  readonly bend?: 1 | -1;
  readonly mix?: number;
}

function bone(
  name: string,
  parent: string | null,
  place: Placement & { readonly length?: number },
  defaults: { readonly x: number; readonly length: number },
): BoneDef {
  return {
    name,
    parent,
    x: place.x ?? defaults.x,
    y: place.y ?? 0,
    rotation: place.rotation ?? 0,
    scaleX: place.scaleX ?? 1,
    scaleY: place.scaleY ?? 1,
    shearX: place.shearX ?? 0,
    length: place.length ?? defaults.length,
  };
}

/** The limb's definition: upper 30 px long at base's origin, lower 20 px long at upper's tip. */
export function limbDef(o: LimbOptions = {}): RigDef {
  const lowerAt = o.lower?.x ?? o.upper?.length ?? 30;
  return {
    id: 'limb',
    bones: [
      { name: 'root', parent: null, x: 0, y: 0, rotation: 0, length: 0 },
      bone('base', 'root', o.base ?? {}, { x: 0, length: 0 }),
      bone('upper', 'base', o.upper ?? {}, { x: 0, length: 30 }),
      bone('lower', 'upper', o.lower ?? {}, { x: lowerAt, length: 20 }),
      bone('aim', o.aimParent ?? 'root', {}, { x: 0, length: 0 }),
    ],
    slots: [],
    skins: {},
    clips: {},
    ik: [
      {
        name: 'reach',
        bones: ['upper', 'lower'],
        target: 'aim',
        bend: o.bend ?? 1,
        mix: o.mix ?? 1,
      },
      { name: 'point', bones: ['upper'], target: 'aim', bend: 1, mix: 1 },
    ],
  };
}

/** The limb compiled, or a thrown error listing what compileRig reported. */
export function limb(o: LimbOptions = {}): Rig {
  const result = compileRig(limbDef(o));
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value;
}

/** Bone `name`'s world point (x, y) in its own axes, after solveWorld. */
export function pointOn(
  r: Rig,
  p: Pose,
  name: string,
  x: number,
  y: number,
): [number, number] {
  const o = (r.boneIndex.get(name) ?? -1) * 6;
  const w = (k: keyof typeof WORLD_OFFSET) =>
    p.world[o + WORLD_OFFSET[k]] ?? Number.NaN;
  return [w('a') * x + w('c') * y + w('tx'), w('b') * x + w('d') * y + w('ty')];
}

/** Bone `name`'s origin in world space. */
export function originOf(r: Rig, p: Pose, name: string): [number, number] {
  return pointOn(r, p, name, 0, 0);
}

/** Bone `name`'s tip, its length along its x axis, in world space. */
export function tipOf(r: Rig, p: Pose, name: string): [number, number] {
  return pointOn(
    r,
    p,
    name,
    r.length[r.boneIndex.get(name) ?? -1] ?? Number.NaN,
    0,
  );
}

/** The distance between two points. */
export function distance(
  a: readonly [number, number],
  b: readonly [number, number],
): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** The cross product of (b - a) and (c - b): positive when the path turns clockwise on screen (y down). */
export function turn(
  a: readonly [number, number],
  b: readonly [number, number],
  c: readonly [number, number],
): number {
  return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
}
