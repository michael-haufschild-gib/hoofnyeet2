/**
 * compileRig's checks of the bone list: names, values, the single root,
 * parents that exist, no parent cycles, and parents before children.
 */

import type { BoneDef } from './def.ts';
import { type RigErrors, suggestName } from './error.ts';

/** Most bones a rig holds: the compiled parent table is 16-bit. */
const MAX_BONES = 32767;

/** Names by index, and the index of each name's first use. */
export interface NameTable {
  readonly names: readonly string[];
  readonly index: ReadonlyMap<string, number>;
}

/**
 * Indexes `items` by name, reporting each repeat as 'duplicate'. `list`
 * is the definition's field (`bones`), `what` the thing it holds.
 */
export function nameTable(
  items: readonly { readonly name: string }[],
  list: string,
  what: string,
  errors: RigErrors,
): NameTable {
  const index = new Map<string, number>();
  items.forEach((item, i) => {
    const first = index.get(item.name);
    if (first === undefined) index.set(item.name, i);
    else
      errors.add(
        'duplicate',
        `${list}[${i}].name`,
        `${list}[${i}] repeats the ${what} name '${item.name}' of ${list}[${first}]: rename one of them, since everything refers to ${what}s by name.`,
      );
  });
  return { names: items.map((item) => item.name), index };
}

/** Reports setup values that are not finite or out of range. */
function checkValues(bone: BoneDef, at: string, errors: RigErrors) {
  errors.finite(`${at}.x`, bone.x, 'a finite number of px');
  errors.finite(`${at}.y`, bone.y, 'a finite number of px');
  errors.finite(`${at}.rotation`, bone.rotation, 'a finite number of radians');
  errors.finite(`${at}.scaleX`, bone.scaleX ?? 1, 'a finite scale factor');
  errors.finite(`${at}.scaleY`, bone.scaleY ?? 1, 'a finite scale factor');
  errors.finite(`${at}.shearX`, bone.shearX ?? 0, 'a finite number of radians');
  const length = `${at}.length`;
  if (!errors.finite(length, bone.length, 'a finite number of px')) return;
  if (bone.length < 0)
    errors.add(
      'invalid',
      length,
      `${length} is ${bone.length}: a bone's length is the distance to its tip, 0 px or more.`,
    );
}

/**
 * Reports a root that is not first and every further bone without a
 * parent; true when the first bone is the root, so parent order can be
 * checked.
 */
function checkRoots(bones: readonly BoneDef[], errors: RigErrors): boolean {
  const roots = bones.flatMap((bone, i) => (bone.parent === null ? [i] : []));
  const [root, ...others] = roots;
  if (root === undefined) {
    errors.add(
      'invalid',
      'bones[0].parent',
      `no bone has parent null, so the rig has no root: set bones[0].parent to null, or add a root bone at the front of bones.`,
    );
    return false;
  }
  const rootName = bones[root]?.name ?? '';
  for (const i of others)
    errors.add(
      'orphan',
      `bones[${i}].parent`,
      `bones[${i}] '${bones[i]?.name ?? ''}' has no parent, but only one bone may be the root ('${rootName}'): set its parent to '${rootName}' or to the bone it hangs from.`,
    );
  if (root === 0) return true;
  errors.add(
    'order',
    `bones[${root}]`,
    `bones[${root}] '${rootName}' is the root (parent null) but comes after bones[0] '${bones[0]?.name ?? ''}': move '${rootName}' to the front of bones, since the root is solved first.`,
  );
  return false;
}

/** Parent index of each bone: -1 for none, -2 for a name no bone has. */
function parentIndexes(
  bones: readonly BoneDef[],
  table: NameTable,
  errors: RigErrors,
): number[] {
  return bones.map((bone, i) => {
    if (bone.parent === null) return -1;
    const parent = table.index.get(bone.parent);
    if (parent !== undefined) return parent;
    errors.add(
      'unknown-ref',
      `bones[${i}].parent`,
      `bones[${i}] '${bone.name}' names parent '${bone.parent}', which is not a bone: ${suggestName(bone.parent, table.names)}`,
    );
    return -2;
  });
}

/**
 * Follows parents up from `start` through bones not yet visited, marking
 * them as on the current walk (state 1); returns them and the bone it
 * stopped at (-1 past the root).
 */
function walkUp(start: number, parents: readonly number[], state: number[]) {
  const walk: number[] = [];
  let bone = start;
  while (bone >= 0 && state[bone] === 0) {
    state[bone] = 1;
    walk.push(bone);
    bone = parents[bone] ?? -1;
  }
  return { walk, stop: bone };
}

/**
 * Marks every bone that lies on a parent cycle and reports each cycle once,
 * at the lowest-indexed bone on it.
 */
function findCycles(
  parents: readonly number[],
  names: readonly string[],
  errors: RigErrors,
) {
  const state = parents.map(() => 0);
  const onCycle = parents.map(() => false);
  for (let start = 0; start < parents.length; start += 1) {
    const { walk, stop } = walkUp(start, parents, state);
    if (stop >= 0 && state[stop] === 1) {
      const loop = walk.slice(walk.indexOf(stop));
      for (const member of loop) onCycle[member] = true;
      reportCycle(loop, parents, names, errors);
    }
    for (const member of walk) state[member] = 2;
  }
  return onCycle;
}

/** True when following parents up from `bone` ends at a bone with parent null. */
function reachesRoot(bone: number, parents: readonly number[]): boolean {
  let at = bone;
  for (let steps = 0; steps <= parents.length; steps += 1) {
    const parent = parents[at] ?? -2;
    if (parent < 0) return parent === -1;
    at = parent;
  }
  return false;
}

/** Reports one parent cycle, naming its bones from child to parent. */
function reportCycle(
  loop: readonly number[],
  parents: readonly number[],
  names: readonly string[],
  errors: RigErrors,
) {
  const first = Math.min(...loop);
  const from = loop.indexOf(first);
  const ordered = [...loop.slice(from), ...loop.slice(0, from), first];
  const chain = ordered.map((bone) => `'${names[bone] ?? ''}'`).join(' → ');
  const outside = names.find((_, bone) => reachesRoot(bone, parents));
  const fix =
    outside === undefined
      ? "set bones[0]'s parent to null, so it is the root"
      : `point one of their parents at a bone that reaches the root, such as '${outside}'`;
  errors.add(
    'cycle',
    `bones[${first}].parent`,
    `bones ${chain} form a parent cycle, so none of them reaches the root: ${fix}.`,
  );
}

/** Reports bones listed before their parent. */
function checkOrder(
  parents: readonly number[],
  onCycle: readonly boolean[],
  names: readonly string[],
  errors: RigErrors,
) {
  parents.forEach((parent, i) => {
    if (parent <= i || onCycle[i] === true) return;
    const name = names[i] ?? '';
    const parentName = names[parent] ?? '';
    errors.add(
      'order',
      `bones[${i}]`,
      `bones[${i}] '${name}' comes before its parent '${parentName}' (bones[${parent}]): move it after '${parentName}', since a parent is solved before its children.`,
    );
  });
}

/**
 * Checks the bone list and returns its name table and each bone's parent
 * index (-1 for the root and for unresolved parents).
 */
export function checkBones(bones: readonly BoneDef[], errors: RigErrors) {
  const table = nameTable(bones, 'bones', 'bone', errors);
  if (bones.length === 0) {
    errors.add(
      'invalid',
      'bones',
      "bones is empty: a rig needs a root bone, such as { name: 'root', parent: null, x: 0, y: 0, rotation: 0, length: 0 }.",
    );
    return { table, parents: [] };
  }
  if (bones.length > MAX_BONES)
    errors.add(
      'invalid',
      'bones',
      `bones holds ${bones.length} bones, more than the ${MAX_BONES} a rig can index: split the rig in two.`,
    );
  bones.forEach((bone, i) => checkValues(bone, `bones[${i}]`, errors));
  const rootFirst = checkRoots(bones, errors);
  const parents = parentIndexes(bones, table, errors);
  const onCycle = findCycles(parents, table.names, errors);
  if (rootFirst) checkOrder(parents, onCycle, table.names, errors);
  return { table, parents: parents.map((p) => Math.max(p, -1)) };
}
