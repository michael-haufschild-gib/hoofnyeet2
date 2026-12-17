/**
 * Skins: which attachment each slot shows under each name. composeSkin
 * layers a rig's skins into one, as Spine's Skin.addSkin does, so a coat, a
 * face and a hat can be combined without a skin for every combination.
 */

import type { Attachment, RigId } from './def.ts';
import { suggestName } from './error.ts';
import type { Rig } from './rig.ts';

/**
 * A skin composeSkin made from layers of one rig's skins: for each slot and
 * attachment name, the attachment the last layer holding it gives.
 */
export interface Skin {
  /** The rig it was composed for. */
  readonly rig: RigId;
  /** The skin names it was composed from, bottom layer first. */
  readonly layers: readonly string[];
  /**
   * Attachments at slot × Rig.attachments.length + attachment index (the
   * index Pose.attachment holds), null where no layer holds that name on
   * that slot.
   */
  readonly attachments: readonly (Attachment | null)[];
}

/** Skin `name` of `r`, or a thrown RangeError naming the nearest skin. */
function layerOf(r: Rig, name: string) {
  const skins = r.def.skins;
  const skin = Object.hasOwn(skins, name) ? skins[name] : undefined;
  if (skin !== undefined) return skin;
  throw new RangeError(
    `Rig '${r.id}' has no skin '${name}': ${suggestName(name, Object.keys(skins))}`,
  );
}

/**
 * Composes `layers` (skin names of `r`, bottom first) into one Skin: each
 * layer's attachments replace the layers' below for the same slot and
 * name, and names no layer holds draw nothing. There is no fallback to a
 * default skin, so list 'default' first to build on it. Throws a
 * RangeError for no layers or a skin the rig does not have.
 */
export function composeSkin(r: Rig, layers: readonly string[]): Skin {
  if (layers.length === 0)
    throw new RangeError(
      `composeSkin got no layers for rig '${r.id}': list its skins bottom first, as ['default'].`,
    );
  const stride = r.attachments.length;
  const attachments: (Attachment | null)[] = Array.from(
    { length: r.slots.length * stride },
    () => null,
  );
  for (const layer of layers)
    for (const [slot, held] of Object.entries(layerOf(r, layer))) {
      const s = r.slotIndex.get(slot) ?? 0;
      for (const [name, attachment] of Object.entries(held))
        attachments[s * stride + (r.attachmentIndex.get(name) ?? 0)] =
          attachment;
    }
  return { rig: r.id, layers: [...layers], attachments };
}

function refuseSkin(r: Rig, skin: Skin): never {
  throw new RangeError(
    `A skin of rig '${skin.rig}' was asked for an attachment of rig '${r.id}': compose the skin from the rig that draws it.`,
  );
}

/**
 * The attachment `skin` gives `slot` for attachment index `attachment`
 * (as Pose.attachment holds it), or null when the slot is hidden (-1) or no
 * layer holds that name there. Throws a RangeError for a skin of another
 * rig. @hot
 */
export function skinAttachment(
  r: Rig,
  skin: Skin,
  slot: number,
  attachment: number,
): Attachment | null {
  if (skin.rig !== r.id) refuseSkin(r, skin);
  const stride = r.attachments.length;
  if (attachment < 0 || attachment >= stride) return null;
  return skin.attachments[slot * stride + attachment] ?? null;
}
