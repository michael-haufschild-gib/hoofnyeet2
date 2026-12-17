/**
 * compileRig's checks of what hangs off the bones: IK constraints (chains
 * of a bone and its child that inherit 'normal', targets neither in the
 * chain nor above it), sockets and physics bodies.
 */

import { type NameTable, nameTable } from './check-bones.ts';
import type { IkDef, PhysicsDef, RigDef } from './def.ts';
import { member, type RigErrors, suggestName } from './error.ts';

/** The bone's index, or -1 after reporting a name that is not a bone. */
function boneRef(
  name: string,
  at: string,
  what: string,
  bones: NameTable,
  errors: RigErrors,
): number {
  const index = bones.index.get(name);
  if (index !== undefined) return index;
  errors.add(
    'unknown-ref',
    at,
    `${what} '${name}', which is not a bone: ${suggestName(name, bones.names)}`,
  );
  return -1;
}

/** True when `bone` is `ancestor` or hangs from it, however deep. */
function hangsFrom(bone: number, ancestor: number, parents: readonly number[]) {
  let at = bone;
  for (let steps = 0; at >= 0 && steps <= parents.length; steps += 1) {
    if (at === ancestor) return true;
    at = parents[at] ?? -1;
  }
  return false;
}

/** True when `bone`'s parents lead to the root, with no cycle on the way. */
function reachesRoot(bone: number, parents: readonly number[]) {
  let at = bone;
  for (let steps = 0; steps <= parents.length; steps += 1) {
    if (at < 0) return true;
    at = parents[at] ?? -1;
  }
  return false;
}

/** Reports a pair whose second bone is not the first bone's child. */
function checkPair(
  ik: IkDef,
  at: string,
  chain: readonly number[],
  bones: NameTable,
  parents: readonly number[],
  errors: RigErrors,
) {
  const [first, second] = chain;
  if (first === undefined || second === undefined || first < 0 || second < 0)
    return;
  const parent = parents[second] ?? -1;
  if (parent === first || (parent < 0 && second !== 0)) return;
  const [upper, lower = ''] = ik.bones;
  const fix =
    parent < 0
      ? `'${lower}' is the root, so it hangs from no bone: list a bone and its direct child.`
      : `'${lower}' hangs from '${bones.names[parent] ?? ''}': list a bone and its direct child, as ['${bones.names[parent] ?? ''}', '${lower}'].`;
  errors.add(
    'invalid',
    `${at}.bones`,
    `${at} '${ik.name}' bends '${upper}' and '${lower}', but ${fix}`,
  );
}

function checkIkTarget(
  ik: IkDef,
  at: string,
  chain: readonly number[],
  target: number,
  bones: NameTable,
  parents: readonly number[],
  errors: RigErrors,
) {
  if (target < 0) return;
  const moved = chain.find(
    (bone) => bone >= 0 && hangsFrom(target, bone, parents),
  );
  if (moved !== undefined) {
    errors.add(
      'cycle',
      `${at}.target`,
      `${at} '${ik.name}' aims at '${ik.target}', which moves with '${bones.names[moved] ?? ''}' that the constraint turns, so every solve would chase its own target: aim at a bone that does not hang from the chain.`,
    );
    return;
  }
  const [first = -1] = chain;
  if (
    first >= 0 &&
    reachesRoot(first, parents) &&
    hangsFrom(first, target, parents)
  )
    errors.add(
      'cycle',
      `${at}.target`,
      `${at} '${ik.name}' aims at '${ik.target}', which '${ik.bones[0] ?? ''}' hangs from: solveIk moves the target bone onto the target, which would drag the chain along and leave the tip short, so aim at a bone the chain does not hang from, such as a child of the root beside the chain.`,
    );
}

/** Reports each chain bone that does not take its parent's whole transform. */
function checkChainInherit(
  def: RigDef,
  ik: IkDef,
  at: string,
  chain: readonly number[],
  errors: RigErrors,
) {
  chain.forEach((bone, j) => {
    const mode = def.bones[bone]?.inherit ?? 'normal';
    if (mode === 'normal') return;
    const name = ik.bones[j] ?? '';
    errors.add(
      'invalid',
      `${at}.bones[${j}]`,
      `${at} '${ik.name}' bends '${name}', which inherits '${mode}': IK turns only bones that take their parent's whole transform, so give '${name}' inherit 'normal' (or leave inherit out), or bend another bone.`,
    );
  });
}

function checkOneIk(
  def: RigDef,
  ik: IkDef,
  at: string,
  bones: NameTable,
  parents: readonly number[],
  errors: RigErrors,
) {
  const chain = ik.bones.map((name, j) =>
    boneRef(
      name,
      `${at}.bones[${j}]`,
      `${at} '${ik.name}' bends bone`,
      bones,
      errors,
    ),
  );
  const target = boneRef(
    ik.target,
    `${at}.target`,
    `${at} '${ik.name}' aims at bone`,
    bones,
    errors,
  );
  checkPair(ik, at, chain, bones, parents, errors);
  checkChainInherit(def, ik, at, chain, errors);
  checkIkTarget(ik, at, chain, target, bones, parents, errors);
  if (!errors.finite(`${at}.mix`, ik.mix, 'a finite fraction from 0 to 1'))
    return;
  if (ik.mix < 0 || ik.mix > 1)
    errors.add(
      'invalid',
      `${at}.mix`,
      `${at}.mix is ${ik.mix}: write a fraction from 0 (pose only) to 1 (solve only).`,
    );
}

/** Checks the IK constraints against the bones and their parents. */
export function checkIk(
  def: RigDef,
  bones: NameTable,
  parents: readonly number[],
  errors: RigErrors,
): void {
  const list = def.ik ?? [];
  nameTable(list, 'ik', 'IK constraint', errors);
  list.forEach((ik, i) =>
    checkOneIk(def, ik, `ik[${i}]`, bones, parents, errors),
  );
}

/** Checks each socket's bone and placement. */
export function checkSockets(
  def: RigDef,
  bones: NameTable,
  errors: RigErrors,
): void {
  for (const [name, socket] of Object.entries(def.sockets ?? {})) {
    const at = member('sockets', name);
    boneRef(socket.bone, `${at}.bone`, `${at} hangs from bone`, bones, errors);
    errors.finite(`${at}.x`, socket.x, 'a finite number of px');
    errors.finite(`${at}.y`, socket.y, 'a finite number of px');
    errors.finite(
      `${at}.rotation`,
      socket.rotation,
      'a finite number of radians',
    );
  }
}

/** True when some skin holds a hull attachment `hull` on a slot of bone `bone`. */
function holdsHull(def: RigDef, bone: string, hull: string): boolean {
  const slots = def.slots
    .filter((slot) => slot.bone === bone)
    .map((slot) => slot.name);
  return Object.values(def.skins).some((skin) =>
    slots.some((slot) => skin[slot]?.[hull]?.type === 'hull'),
  );
}

function checkHullRef(
  def: RigDef,
  bone: string,
  body: PhysicsDef,
  at: string,
  errors: RigErrors,
) {
  if (body.shape !== 'hull') {
    if (body.hull !== undefined)
      errors.add(
        'invalid',
        `${at}.hull`,
        `${at}.hull is set but shape is '${body.shape}': set shape to 'hull', or delete hull.`,
      );
    return;
  }
  if (body.hull === undefined)
    errors.add(
      'invalid',
      `${at}.hull`,
      `${at} has shape 'hull' but no hull: name a hull attachment of a slot on '${bone}', or pick shape 'box' or 'capsule'.`,
    );
  else if (!holdsHull(def, bone, body.hull))
    errors.add(
      'unknown-ref',
      `${at}.hull`,
      `${at}.hull names '${body.hull}', which no skin holds as a hull attachment on a slot of '${bone}': add { type: 'hull', points } under such a slot, or fix the name.`,
    );
}

function checkLimits(
  limits: readonly [number, number],
  at: string,
  errors: RigErrors,
) {
  const [low, high] = limits;
  const finite = [low, high].map((v, i) =>
    errors.finite(`${at}[${i}]`, v, 'a finite number of radians'),
  );
  if (!finite.includes(false) && low > high)
    errors.add(
      'invalid',
      at,
      `${at} is [${low}, ${high}]: write [min, max] radians with min at most max.`,
    );
}

function checkBody(
  def: RigDef,
  bone: string,
  body: PhysicsDef,
  bones: NameTable,
  errors: RigErrors,
) {
  const at = member('physics', bone);
  if (!bones.index.has(bone))
    errors.add(
      'unknown-ref',
      at,
      `${at} gives a body to '${bone}', which is not a bone: ${suggestName(bone, bones.names)}`,
    );
  checkHullRef(def, bone, body, at, errors);
  if (body.limits !== undefined)
    checkLimits(body.limits, `${at}.limits`, errors);
  const density = body.density;
  if (
    density === undefined ||
    !errors.finite(`${at}.density`, density, 'a finite density above 0')
  )
    return;
  if (density <= 0)
    errors.add(
      'invalid',
      `${at}.density`,
      `${at}.density is ${density}: write a density above 0, relative to the rig's other bodies.`,
    );
}

/** Checks each physics body's bone, shape, joint limits and density. */
export function checkPhysics(
  def: RigDef,
  bones: NameTable,
  errors: RigErrors,
): void {
  for (const [bone, body] of Object.entries(def.physics ?? {}))
    checkBody(def, bone, body, bones, errors);
}
