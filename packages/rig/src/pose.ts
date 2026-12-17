/**
 * Poses: one rig's bone transforms, attachments, tints and draw order in
 * flat typed arrays, written by sampling and procedural layers, solved to
 * world transforms by solveWorld and drawn by a view.
 */

import type { Rig } from './rig.ts';
import type { BoneChannel } from './def.ts';

/** Numbers per bone in Pose.local and Pose.world. */
export const POSE_STRIDE = 6;

/**
 * Where each channel sits in a bone's six Pose.local numbers: bone i's
 * rotation is `local[i * POSE_STRIDE + LOCAL_OFFSET.rotate]`.
 */
export const LOCAL_OFFSET: Readonly<Record<BoneChannel, number>> = {
  x: 0,
  y: 1,
  rotate: 2,
  scaleX: 3,
  scaleY: 4,
  shearX: 5,
};

/**
 * Where each matrix entry sits in a bone's six Pose.world numbers, as Pixi
 * and canvas order them: a point (x, y) on the bone lands at
 * (a x + c y + tx, b x + d y + ty).
 */
export const WORLD_OFFSET = { a: 0, b: 1, c: 2, d: 3, tx: 4, ty: 5 } as const;

/**
 * One pose of a rig. `local` holds each bone's transform from its parent
 * (x y rotation scaleX scaleY shearX, px and radians) and `world` its
 * matrix after solveWorld (a b c d tx ty); per slot, `attachment` is an
 * index into Rig.attachments (-1 hides the slot) and `rgba` its tint;
 * `order` lists slot indexes back to front. Whatever writes `order` sets
 * `orderChanged` when the order differs; the view that re-sorts clears it.
 */
export interface Pose {
  readonly local: Float64Array;
  readonly world: Float64Array;
  readonly attachment: Int16Array;
  readonly rgba: Uint32Array;
  readonly order: Uint8Array;
  orderChanged: boolean;
}

/**
 * A layer that poses a rig from game input: it writes `p`'s local
 * channels, attachments and tints on top of what sample or setupPose left,
 * before solveIk and solveWorld. Its input comes from sim ticks (a tick's
 * time plus the frame's aheadS, never a frame's dt), so the same moment
 * gives the same pose at any frame rate. Resolve indexes once with
 * channelAt, slotAt and attachmentAt rather than by name every tick.
 */
export type Procedural<I> = (r: Rig, p: Pose, input: I) => void;
