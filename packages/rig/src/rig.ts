/**
 * The compiled rig: what compileRig makes of a RigDef, and what every pose
 * function reads.
 */

import type { Blend, ClipEvent, Inherit, RigDef, RigId } from './def.ts';

/** Rig.inherit's code for each inherit mode. */
export const INHERIT_CODE = {
  normal: 0,
  noRotation: 1,
  noScale: 2,
} as const satisfies Record<Inherit, number>;

/**
 * KeyTable.curves' code for each way a key eases into the next: linear,
 * stepped or a cubic bezier.
 */
export const CURVE_CODE = { linear: 0, stepped: 1, bezier: 2 } as const;

/**
 * One timeline's keys as typed arrays: times (s), values, and per key its
 * CURVE_CODE to the next one, with four bezier handles per key (zeros
 * unless the curve is a bezier).
 */
export interface KeyTable {
  readonly times: Float64Array;
  /**
   * Channel values, tints as 0xRRGGBBAA, attachment indexes into
   * Rig.attachments (-1 hides the slot) or draw-order indexes into
   * ClipTable.orders.
   */
  readonly values: Float64Array;
  readonly curves: Uint8Array;
  readonly handles: Float64Array;
}

/**
 * A bone channel's timeline: `at` is the channel's index in Pose.local;
 * 'add' keys add to the setup value (rotate, x, y, shearX) and 'multiply'
 * keys scale it (scaleX, scaleY).
 */
export interface ChannelTable extends KeyTable {
  readonly at: number;
  readonly combine: 'add' | 'multiply';
}

/** A slot's tint or attachment timeline. */
export interface SlotTable extends KeyTable {
  readonly slot: number;
}

/**
 * One clip, flattened for sampling. `channelOf` maps each Pose.local index
 * to the index in `channels` of the timeline driving it, -1 for none;
 * `tintOf` does the same per slot for `tints`. `orders` holds one draw
 * order per drawOrder key, back to front, the rig's setup order for a null
 * key.
 */
export interface ClipTable {
  readonly name: string;
  readonly duration: number;
  readonly channels: readonly ChannelTable[];
  readonly channelOf: Int32Array;
  readonly tints: readonly SlotTable[];
  readonly tintOf: Int32Array;
  readonly attachments: readonly SlotTable[];
  readonly drawOrder: KeyTable | null;
  readonly orders: readonly Uint8Array[];
  readonly events: readonly ClipEvent[];
}

/**
 * An IK constraint, compiled: bone indexes of the chain (`second` -1 for a
 * single bone) and of the target, the way a pair folds, and the rig's mix.
 */
export interface IkTable {
  readonly name: string;
  readonly first: number;
  readonly second: number;
  readonly target: number;
  readonly bend: 1 | -1;
  readonly mix: number;
}

/**
 * A socket, compiled: its bone's index and its placement on that bone as
 * a matrix in Pose.world's order (a b c d tx ty).
 */
export interface SocketTable {
  readonly name: string;
  readonly bone: number;
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly d: number;
  readonly tx: number;
  readonly ty: number;
}

/**
 * A compiled rig: the definition it came from plus index tables. Bones and
 * slots keep their definition order; indexes below refer to it. Read-only
 * once compiled, so one Rig serves every pose and view of it.
 */
export interface Rig {
  readonly id: RigId;
  readonly def: RigDef;
  /** Bone names by index; the root is 0 and parents precede children. */
  readonly bones: readonly string[];
  readonly boneIndex: ReadonlyMap<string, number>;
  /** Each bone's parent index, -1 for the root. */
  readonly parent: Int16Array;
  /** Each bone's inherit mode, as INHERIT_CODE numbers it. */
  readonly inherit: Uint8Array;
  /** Each bone's length, px along its local x axis. */
  readonly length: Float64Array;
  /** The setup pose as Pose.local holds it: x y rotation scaleX scaleY shearX per bone. */
  readonly setup: Float64Array;
  /** Slot names in setup draw order (first drawn furthest back). */
  readonly slots: readonly string[];
  readonly slotIndex: ReadonlyMap<string, number>;
  /** Each slot's bone index. */
  readonly slotBone: Int16Array;
  readonly blend: readonly Blend[];
  /** Every attachment name some skin holds, in order of first appearance. */
  readonly attachments: readonly string[];
  readonly attachmentIndex: ReadonlyMap<string, number>;
  /** Each slot's setup attachment, an index into attachments, -1 for none. */
  readonly setupAttachment: Int16Array;
  /** Each slot's setup tint, 0xRRGGBBAA. */
  readonly setupRgba: Uint32Array;
  /** Every frame the skins draw, in order of first appearance. */
  readonly frames: readonly string[];
  /** The setup draw order, slot indexes back to front (0, 1, 2, …). */
  readonly setupOrder: Uint8Array;
  /** Each clip of the definition flattened for sampling, by name. */
  readonly clips: ReadonlyMap<string, ClipTable>;
  /** Each IK constraint by name, in definition order. */
  readonly ik: ReadonlyMap<string, IkTable>;
  /** Each socket by name. */
  readonly sockets: ReadonlyMap<string, SocketTable>;
}
