/**
 * The setup pose: new poses start in it, and every tick's sampling starts
 * from it again.
 */

import type { Rig } from './rig.ts';
import type { Pose } from './pose.ts';
import { IDENTITY_AFFINE, solveWorld } from './world.ts';

/** Resets `p` to the rig's setup pose; world is left for solveWorld. @hot */
export function setupPose(r: Rig, p: Pose): void {
  p.local.set(r.setup);
  p.attachment.set(r.setupAttachment);
  p.rgba.set(r.setupRgba);
  const order = p.order;
  for (let i = 0; i < order.length; i += 1) {
    if (order[i] === i) continue;
    order[i] = i;
    p.orderChanged = true;
  }
}

/**
 * A new pose of `r` in its setup pose, solved with the rig at the origin
 * (IDENTITY_AFFINE), with orderChanged set so a view sorts it once.
 */
export function createPose(r: Rig): Pose {
  const slots = r.slots.length;
  const p: Pose = {
    local: new Float64Array(r.setup.length),
    world: new Float64Array(r.setup.length),
    attachment: new Int16Array(slots),
    rgba: new Uint32Array(slots),
    order: Uint8Array.from(r.slots, (_, i) => i),
    orderChanged: true,
  };
  setupPose(r, p);
  solveWorld(r, p, IDENTITY_AFFINE);
  return p;
}
