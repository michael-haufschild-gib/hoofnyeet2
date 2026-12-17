/**
 * dumpPose: a pose as text with six decimals, one line per bone and per
 * slot, for golden files and test failures that diff line by line.
 */

import type { Rig } from './rig.ts';
import { type Pose, POSE_STRIDE } from './pose.ts';

/** `value` with six decimals; a negative value that rounds to zero prints as 0. */
function fixed(value: number): string {
  const text = value.toFixed(6);
  return text === '-0.000000' ? '0.000000' : text;
}

/** One bone's numbers of `values` from `o`, separated by spaces. */
function bone(values: Float64Array, o: number): string {
  const shown: string[] = [];
  for (let k = 0; k < POSE_STRIDE; k += 1)
    shown.push(fixed(values[o + k] ?? 0));
  return shown.join(' ');
}

/** `n` and `noun`, plural unless n is 1. */
function count(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? '' : 's'}`;
}

/** One slot's line: its attachment ('none' when hidden) and tint in hex. */
function slotLine(r: Rig, p: Pose, slot: number): string {
  const index = p.attachment[slot] ?? -1;
  const shown = index < 0 ? 'none' : (r.attachments[index] ?? `#${index}`);
  const rgba = (p.rgba[slot] ?? 0).toString(16).padStart(8, '0');
  return `slot ${r.slots[slot] ?? slot}: ${shown} ${rgba}`;
}

/**
 * The pose as text: a header, then per bone its local channels (x y
 * rotation scaleX scaleY shearX) and world matrix (a b c d tx ty), then per
 * slot in draw order its attachment and tint. Numbers print with six
 * decimals, so poses solved with dmath print the same in every engine;
 * solve the world first.
 */
export function dumpPose(r: Rig, p: Pose): string {
  const lines = [
    `rig ${r.id}: ${count(r.bones.length, 'bone')}, ${count(r.slots.length, 'slot')}`,
  ];
  r.bones.forEach((name, i) => {
    lines.push(
      `bone ${name}: ${bone(p.local, i * POSE_STRIDE)} | ${bone(p.world, i * POSE_STRIDE)}`,
    );
  });
  for (let k = 0; k < p.order.length; k += 1)
    lines.push(slotLine(r, p, p.order[k] ?? k));
  return `${lines.join('\n')}\n`;
}
