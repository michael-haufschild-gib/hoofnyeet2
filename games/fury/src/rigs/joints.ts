/**
 * Joint positions are in the parent’s
 * axes. Pivots refer to the full cell in 288ths including its transparent gutter.
 * A negative edge mirrors the joint. Depth is independent of bone order so a
 * hand can pass behind its own shoulder.
 */
import type {
  BoneDef,
  ClipDef,
  Curve,
  RegionAttachment,
  RigDef,
  RigId,
  SocketDef,
  Timeline,
} from '../../../../packages/rig/src/index';
import { SWING } from './pony-keys';

type Cell = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
type Picture = Cell | readonly [Cell | null, Cell, ...Cell[]];
type Pivot = readonly [number, number];
/** A hinged part, positioned in the axes of its parent and layered by depth. */
export type CastJoint = readonly [
  name: string,
  parent: string,
  picture: Picture,
  x: number,
  y: number,
  edge: number,
  depth: number,
  pivot?: Pivot,
  angle?: number,
  rgba?: number,
];
/** A point that follows a named bone in a puppet. */
export type CastPin = readonly [bone: string, x: number, y: number];

type Key = readonly [time: number, value: number, curve?: Curve];

function motion(
  kind: 'x' | 'y' | 'rotate',
  bone: string,
  keys: readonly Key[],
): Timeline {
  return {
    kind,
    bone,
    keys: keys.map(([t, v, curve = SWING]) => ({ t, v, curve })),
  };
}

/** Turn a joint around its pivot. */
export function hinge(bone: string, ...keys: Key[]) {
  return motion('rotate', bone, keys);
}

/** Move along the parent’s right axis. */
export function across(bone: string, ...keys: Key[]) {
  return motion('x', bone, keys);
}

/** Move along the parent’s down axis. */
export function heave(bone: string, ...keys: Key[]) {
  return motion('y', bone, keys);
}

/** Switch a slot between its painted expressions, or stow its prop. */
export function reveal(
  slot: string,
  ...keys: (readonly [number, Cell | null])[]
): Timeline {
  return {
    kind: 'attachment',
    slot,
    keys: keys.map(([t, cell]) => ({
      t,
      v: cell === null ? null : String(cell),
    })),
  };
}

function limb([
  name,
  parent,
  ,
  x,
  y,
  edge,
  ,
  ,
  rotation = 0,
]: CastJoint): BoneDef {
  return { name, parent, x, y, rotation, scaleX: Math.sign(edge), length: 0 };
}

function region(cell: Cell, edge: number, pivot: Pivot): RegionAttachment {
  const size = Math.abs(edge);
  return {
    type: 'region',
    frame: String(cell),
    x: 0,
    y: 0,
    rotation: 0,
    w: size,
    h: size,
    pivot: [pivot[0] / 288, pivot[1] / 288],
  };
}

function pictures([
  name,
  ,
  picture,
  ,
  ,
  edge,
  ,
  pivot = [144, 144],
]: CastJoint) {
  const skin: Record<string, RegionAttachment> = {};
  const cells = typeof picture === 'number' ? [picture] : picture;
  for (const cell of cells)
    if (cell !== null) skin[String(cell)] = region(cell, edge, pivot);
  return [name, skin] as const;
}

/** Locate a point in a cast member’s own axes. */
export function castSocket([bone, x, y]: CastPin): SocketDef {
  return { bone, x, y, rotation: 0 };
}

/** Time a sequence in fractions of a single stroke. */
export function strokeClip(timelines: readonly Timeline[]): ClipDef {
  return { duration: 1, timelines };
}

/** Compile the same hinged parts, pivots and depth ordering for a mob or a boss. */
export function castRig(
  id: RigId,
  joints: readonly CastJoint[],
  clips: RigDef['clips'],
  sockets: Readonly<Record<string, SocketDef>>,
): RigDef {
  const ordered = [...joints].sort((a, b) => a[6] - b[6]);
  return {
    id,
    bones: [
      { name: 'root', parent: null, x: 0, y: 0, rotation: 0, length: 0 },
      ...joints.map(limb),
    ],
    slots: ordered.map(([name, , picture, , , , , , , rgba]) => {
      const cell = typeof picture === 'number' ? picture : picture[0];
      return {
        ...(rgba === undefined ? {} : { rgba }),
        bone: name,
        name,
        attachment: cell === null ? null : String(cell),
      };
    }),
    skins: { default: Object.fromEntries(ordered.map(pictures)) },
    clips,
    sockets,
  };
}
