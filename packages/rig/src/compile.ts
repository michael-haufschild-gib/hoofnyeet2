/**
 * compileRig: a RigDef checked and flattened into the index tables the pose
 * functions read, so sampling and solving walk typed arrays instead of
 * names.
 */

import { dmath, err, ok, type Result } from '@kiln/core';
import { checkBones, type NameTable } from './check-bones.ts';
import { checkClips } from './check-clips.ts';
import { compileClips } from './clip/tables.ts';
import { checkIk, checkPhysics, checkSockets } from './check-constraints.ts';
import {
  checkSetupAttachments,
  checkSkins,
  checkSlots,
  type HeldAttachments,
} from './check-slots.ts';
import type { RigDef } from './def.ts';
import { type RigError, RigErrors } from './error.ts';
import { POSE_STRIDE } from './pose.ts';
import {
  type IkTable,
  INHERIT_CODE,
  type Rig,
  type SocketTable,
} from './rig.ts';

/** Every attachment name, and every frame, the skins hold, first appearance first. */
function skinNames(def: RigDef) {
  const names = new Set<string>();
  const frames = new Set<string>();
  for (const skin of Object.values(def.skins))
    for (const bySlot of Object.values(skin))
      for (const [name, attachment] of Object.entries(bySlot)) {
        names.add(name);
        if ('frame' in attachment) frames.add(attachment.frame);
      }
  return { names: [...names], frames: [...frames] };
}

/** The bone tables of a checked definition. */
function boneTables(def: RigDef, parents: readonly number[]) {
  const count = def.bones.length;
  const setup = new Float64Array(count * POSE_STRIDE);
  const length = new Float64Array(count);
  const inherit = new Uint8Array(count);
  def.bones.forEach((bone, i) => {
    setup.set(
      [
        bone.x,
        bone.y,
        bone.rotation,
        bone.scaleX ?? 1,
        bone.scaleY ?? 1,
        bone.shearX ?? 0,
      ],
      i * POSE_STRIDE,
    );
    length[i] = bone.length;
    inherit[i] = INHERIT_CODE[bone.inherit ?? 'normal'];
  });
  return { parent: Int16Array.from(parents), inherit, length, setup };
}

/** The slot tables of a checked definition. */
function slotTables(
  def: RigDef,
  bones: NameTable,
  attachmentIndex: ReadonlyMap<string, number>,
) {
  const slots = def.slots;
  return {
    slotBone: Int16Array.from(slots, (slot) => bones.index.get(slot.bone) ?? 0),
    blend: slots.map((slot) => slot.blend ?? 'normal'),
    setupAttachment: Int16Array.from(slots, (slot) =>
      slot.attachment === null
        ? -1
        : (attachmentIndex.get(slot.attachment) ?? -1),
    ),
    setupRgba: Uint32Array.from(slots, (slot) => slot.rgba ?? 0xffffffff),
  };
}

/** The IK constraints of a checked definition, by name. */
function ikTables(def: RigDef, bones: NameTable): Map<string, IkTable> {
  const at = (name: string) => bones.index.get(name) ?? 0;
  return new Map(
    (def.ik ?? []).map((ik) => [
      ik.name,
      {
        name: ik.name,
        first: at(ik.bones[0]),
        second: ik.bones[1] === undefined ? -1 : at(ik.bones[1]),
        target: at(ik.target),
        bend: ik.bend,
        mix: ik.mix,
      },
    ]),
  );
}

/** The sockets of a checked definition, by name, each as a matrix on its bone. */
function socketTables(def: RigDef, bones: NameTable): Map<string, SocketTable> {
  return new Map(
    Object.entries(def.sockets ?? {}).map(([name, socket]) => {
      const cos = dmath.cos(socket.rotation);
      const sin = dmath.sin(socket.rotation);
      return [
        name,
        {
          name,
          bone: bones.index.get(socket.bone) ?? 0,
          a: cos,
          b: sin,
          c: -sin,
          d: cos,
          tx: socket.x,
          ty: socket.y,
        },
      ];
    }),
  );
}

function buildRig(
  def: RigDef,
  bones: NameTable,
  slots: NameTable,
  parents: readonly number[],
): Rig {
  const { names, frames } = skinNames(def);
  const attachmentIndex = new Map(names.map((name, i) => [name, i]));
  const setupOrder = Uint8Array.from(slots.names, (_, i) => i);
  const clips = compileClips(def, {
    boneIndex: bones.index,
    slotIndex: slots.index,
    attachmentIndex,
    setupOrder,
  });
  return {
    id: def.id,
    def,
    bones: bones.names,
    boneIndex: bones.index,
    ...boneTables(def, parents),
    slots: slots.names,
    slotIndex: slots.index,
    ...slotTables(def, bones, attachmentIndex),
    attachments: names,
    attachmentIndex,
    frames,
    setupOrder,
    clips,
    ik: ikTables(def, bones),
    sockets: socketTables(def, bones),
  };
}

/** Runs every check, in definition order, and returns what the skins hold. */
function check(
  def: RigDef,
  frames: ReadonlySet<string> | undefined,
  errors: RigErrors,
) {
  const { table: bones, parents } = checkBones(def.bones, errors);
  const slots = checkSlots(def, bones, errors);
  const held: HeldAttachments = checkSkins(def, slots, frames, errors);
  checkSetupAttachments(def, held, errors);
  checkClips(def, { bones, slots, held }, errors);
  checkIk(def, bones, parents, errors);
  checkSockets(def, bones, errors);
  checkPhysics(def, bones, errors);
  return { bones, slots, parents };
}

/**
 * Checks a rig definition and compiles it. Every problem is reported, each
 * with its path and the edit that fixes it: duplicate names, a second root
 * or a root out of place, references to bones, slots or attachments nothing
 * defines, parent cycles, bones before their parents, values out of range,
 * keys out of order, and (when `frames` lists the atlas) frames it lacks.
 */
export function compileRig(
  def: RigDef,
  frames?: ReadonlySet<string>,
): Result<Rig, RigError[]> {
  const errors = new RigErrors();
  const { bones, slots, parents } = check(def, frames, errors);
  if (errors.list.length > 0) return err(errors.list);
  return ok(buildRig(def, bones, slots, parents));
}
