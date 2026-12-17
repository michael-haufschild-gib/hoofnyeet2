/**
 * compileRig's checks of slots and skins: slot names and bones, tints,
 * attachment values, frames the atlas has, and setup attachments some skin
 * holds.
 */

import { type NameTable, nameTable } from './check-bones.ts';
import type {
  Attachment,
  RegionAttachment,
  RigDef,
  SlicedAttachment,
} from './def.ts';
import { member, type RigErrors, suggestName } from './error.ts';

/** Most slots a pose can order: Pose.order holds one byte per slot. */
const MAX_SLOTS = 256;
/** Most attachment names a rig holds: Pose.attachment is 16-bit. */
const MAX_ATTACHMENTS = 32767;
const RGBA_MAX = 0xffffffff;

/**
 * The attachment names some skin holds for each slot, by slot index; slots
 * that share a name (an error itself) share one set.
 */
export type HeldAttachments = readonly ReadonlySet<string>[];

/** Reports a tint that is not a whole 0xRRGGBBAA value. */
export function checkRgba(value: number, at: string, errors: RigErrors): void {
  if (Number.isInteger(value) && value >= 0 && value <= RGBA_MAX) return;
  errors.add(
    'invalid',
    at,
    `${at} is ${value}: write a whole number from 0 to 0xffffffff, as 0xRRGGBBAA (0xffffffff draws the image as it is).`,
  );
}

/** Checks the slot list against the bones and returns its name table. */
export function checkSlots(
  def: RigDef,
  bones: NameTable,
  errors: RigErrors,
): NameTable {
  const slots = nameTable(def.slots, 'slots', 'slot', errors);
  if (def.slots.length > MAX_SLOTS)
    errors.add(
      'invalid',
      'slots',
      `slots holds ${def.slots.length} slots, more than the ${MAX_SLOTS} a pose can order: merge slots that never overlap, or split the rig in two.`,
    );
  def.slots.forEach((slot, i) => {
    const at = `slots[${i}]`;
    if (!bones.index.has(slot.bone))
      errors.add(
        'unknown-ref',
        `${at}.bone`,
        `${at} '${slot.name}' sits on bone '${slot.bone}', which is not a bone: ${suggestName(slot.bone, bones.names)}`,
      );
    if (slot.rgba !== undefined) checkRgba(slot.rgba, `${at}.rgba`, errors);
  });
  return slots;
}

/** Reports a size that is not above 0 px. */
function checkSize(at: string, value: number, errors: RigErrors) {
  if (!errors.finite(at, value, 'a size in px above 0')) return;
  if (value <= 0)
    errors.add(
      'invalid',
      at,
      `${at} is ${value}: a size is above 0 px; to hide a slot, set its attachment to null.`,
    );
}

/** Reports a frame the atlas lacks, when the atlas is known. */
function checkFrame(
  frame: string,
  at: string,
  frames: ReadonlySet<string> | undefined,
  errors: RigErrors,
) {
  if (frames === undefined || frames.has(frame)) return;
  errors.add(
    'missing-frame',
    at,
    `${at} '${frame}' is not in the atlas: ${suggestName(frame, [...frames])} Add the image to the atlas or fix the frame name.`,
  );
}

function checkRegion(
  a: RegionAttachment,
  at: string,
  frames: ReadonlySet<string> | undefined,
  errors: RigErrors,
) {
  errors.finite(`${at}.x`, a.x, 'a finite number of px');
  errors.finite(`${at}.y`, a.y, 'a finite number of px');
  errors.finite(`${at}.rotation`, a.rotation, 'a finite number of radians');
  checkSize(`${at}.w`, a.w, errors);
  checkSize(`${at}.h`, a.h, errors);
  errors.finite(`${at}.pivot[0]`, a.pivot[0], 'a finite fraction of w');
  errors.finite(`${at}.pivot[1]`, a.pivot[1], 'a finite fraction of h');
  checkFrame(a.frame, `${at}.frame`, frames, errors);
}

function checkSliced(
  a: SlicedAttachment,
  at: string,
  frames: ReadonlySet<string> | undefined,
  errors: RigErrors,
) {
  const ends = [...a.from, ...a.to].map((v, i) =>
    errors.finite(
      `${at}.${i < 2 ? 'from' : 'to'}[${i % 2}]`,
      v,
      'a finite number of px in the frame',
    ),
  );
  checkSize(`${at}.w`, a.w, errors);
  checkFrame(a.frame, `${at}.frame`, frames, errors);
  if (ends.includes(false)) return;
  if (a.from[0] === a.to[0] && a.from[1] === a.to[1])
    errors.add(
      'invalid',
      `${at}.to`,
      `${at}.from and ${at}.to are the same point, so the strip has no length: set them to the two ends of the limb in the frame.`,
    );
}

function checkHull(points: readonly number[], at: string, errors: RigErrors) {
  points.forEach((v, i) =>
    errors.finite(`${at}.points[${i}]`, v, 'a finite number of px'),
  );
  if (points.length >= 6 && points.length % 2 === 0) return;
  errors.add(
    'invalid',
    `${at}.points`,
    `${at}.points holds ${points.length} numbers: write x, y pairs for at least 3 corners (6 numbers or more, an even count).`,
  );
}

function checkAttachment(
  a: Attachment,
  at: string,
  frames: ReadonlySet<string> | undefined,
  errors: RigErrors,
) {
  if (a.type === 'region') checkRegion(a, at, frames, errors);
  else if (a.type === 'sliced') checkSliced(a, at, frames, errors);
  else if (a.type === 'hull') checkHull(a.points, at, errors);
  else {
    errors.finite(`${at}.x`, a.x, 'a finite number of px');
    errors.finite(`${at}.y`, a.y, 'a finite number of px');
    errors.finite(`${at}.rotation`, a.rotation, 'a finite number of radians');
  }
}

/** Checks one skin, adding the names it holds to `held`. */
function checkSkin(
  def: RigDef,
  skin: string,
  slots: NameTable,
  frames: ReadonlySet<string> | undefined,
  held: ReadonlyMap<string, Set<string>>,
  errors: RigErrors,
) {
  const bySlot = def.skins[skin] ?? {};
  for (const slotName of Object.keys(bySlot)) {
    const at = member(member('skins', skin), slotName);
    const names = held.get(slotName);
    if (names === undefined) {
      errors.add(
        'unknown-ref',
        at,
        `${at} holds attachments for slot '${slotName}', which is not a slot: ${suggestName(slotName, slots.names)}`,
      );
      continue;
    }
    for (const [name, attachment] of Object.entries(bySlot[slotName] ?? {})) {
      names.add(name);
      checkAttachment(attachment, member(at, name), frames, errors);
    }
  }
}

/**
 * Checks every skin's attachments (and their frames, when `frames` lists
 * the atlas) and returns the names some skin holds for each slot.
 */
export function checkSkins(
  def: RigDef,
  slots: NameTable,
  frames: ReadonlySet<string> | undefined,
  errors: RigErrors,
): HeldAttachments {
  const byName = new Map(slots.names.map((name) => [name, new Set<string>()]));
  for (const skin of Object.keys(def.skins))
    checkSkin(def, skin, slots, frames, byName, errors);
  const held = slots.names.map((name) => byName.get(name) ?? new Set<string>());
  const names = new Set(held.flatMap((set) => [...set]));
  if (names.size > MAX_ATTACHMENTS)
    errors.add(
      'invalid',
      'skins',
      `the skins hold ${names.size} attachment names, more than the ${MAX_ATTACHMENTS} a pose can index: reuse names across skins, since a skin picks the image per slot.`,
    );
  return held;
}

/** Reports a setup attachment that no skin holds for its slot. */
export function checkSetupAttachments(
  def: RigDef,
  held: HeldAttachments,
  errors: RigErrors,
): void {
  def.slots.forEach((slot, i) => {
    const name = slot.attachment;
    const known = held[i];
    if (name === null || known === undefined || known.has(name)) return;
    errors.add(
      'unknown-ref',
      `slots[${i}].attachment`,
      `slots[${i}] '${slot.name}' starts with attachment '${name}', which no skin holds for slot '${slot.name}': ${suggestName(name, [...known])} Add it under the slot in a skin, or set attachment to null.`,
    );
  });
}
