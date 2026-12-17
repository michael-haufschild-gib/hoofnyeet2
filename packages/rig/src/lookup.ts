/**
 * Name lookups for procedural layers and views: resolve a bone channel, a
 * slot or an attachment once, outside the tick, then read and write the
 * pose by index.
 */

import type { BoneChannel } from './def.ts';
import { suggestName } from './error.ts';
import { LOCAL_OFFSET, POSE_STRIDE } from './pose.ts';
import type { Rig } from './rig.ts';

/** `name`'s index in `index`, or a thrown RangeError naming the nearest of `names`. */
function indexOf(
  r: Rig,
  index: ReadonlyMap<string, number>,
  names: readonly string[],
  what: string,
  name: string,
): number {
  const found = index.get(name);
  if (found !== undefined) return found;
  throw new RangeError(
    `Rig '${r.id}' has no ${what} '${name}': ${suggestName(name, names)}`,
  );
}

/**
 * Where bone `bone`'s channel `channel` sits in Pose.local. Throws a
 * RangeError naming the nearest bone for a bone the rig does not have.
 */
export function channelAt(r: Rig, bone: string, channel: BoneChannel): number {
  const i = indexOf(r, r.boneIndex, r.bones, 'bone', bone);
  return i * POSE_STRIDE + LOCAL_OFFSET[channel];
}

/**
 * Slot `slot`'s index in Pose.attachment and Pose.rgba (and the value
 * Pose.order lists). Throws a RangeError naming the nearest slot for a slot
 * the rig does not have.
 */
export function slotAt(r: Rig, slot: string): number {
  return indexOf(r, r.slotIndex, r.slots, 'slot', slot);
}

/**
 * Attachment `name`'s index, the value Pose.attachment holds to show it.
 * Throws a RangeError naming the nearest attachment for a name no skin
 * holds.
 */
export function attachmentAt(r: Rig, name: string): number {
  return indexOf(r, r.attachmentIndex, r.attachments, 'attachment', name);
}
