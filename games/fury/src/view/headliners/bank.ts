import { ease } from '../../../../../packages/core/src/index';
import {
  LOCAL_OFFSET,
  POSE_STRIDE,
  skinAttachment,
  type Attachment,
  type Pose,
  type Rig,
  type Skin,
  type SocketTable,
} from '../../../../../packages/rig/src/index';
import type { Side } from '../../sim/types/types';

type Point = { x: number; y: number };
const PROFILE = 0.78;

// The two long-handled props swing tip-first. The saucer's rim is already
// pitched in the painting, so level that edge rather than the atlas cell.
function blade(rig: Rig, slot: number) {
  const name = rig.slots[slot];
  if (rig.id === 'concession' && name === 'near') return -1;
  if (rig.id === 'blue-bastard' && name === 'coffin') return 1;
  return 0;
}

function centre(cell: Attachment | null, axis: 0 | 1) {
  if (cell?.type !== 'region') return 0;
  return (0.5 - cell.pivot[axis]) * (axis ? cell.h : cell.w);
}

// Read the unwrapped hinge angles. A recoil can swing the wrist past half
// a turn while it's banking. Using atan2 there would unwind it in one draw.
function bend(rig: Rig, pose: Pose, bone: number, lever: number) {
  const angle = bone * POSE_STRIDE + LOCAL_OFFSET.rotate;
  let tilt = pose.local[angle] ?? 0;
  let rest = rig.setup[angle] ?? 0;
  for (let i = rig.parent[bone] ?? -1; i >= 0; i = rig.parent[i] ?? -1) {
    const o = i * POSE_STRIDE;
    const flip = Math.sign(pose.local[o + LOCAL_OFFSET.scaleX] ?? 1);
    tilt = (pose.local[o + LOCAL_OFFSET.rotate] ?? 0) + tilt * flip;
    rest = (rig.setup[o + LOCAL_OFFSET.rotate] ?? 0) + rest * flip;
  }
  if (lever) return tilt - lever * Math.PI * 0.5;
  if (rig.bones[bone] === 'saucer') return tilt + Math.atan2(59, 260 * PROFILE);
  return tilt - Math.round(rest / Math.PI) * Math.PI;
}

// The paint turns about its centre, even if a lever's hinge is at the edge
// of the cell. Its reach foreshortens, but the part itself keeps its volume.
function swivel(
  w: Float64Array,
  i: number,
  x: number,
  y: number,
  yaw: number,
  lag: number,
  from: number,
  lean: number,
  roll: number,
) {
  const a = w[i] ?? 1,
    b = w[i + 1] ?? 0;
  const c = w[i + 2] ?? 0,
    d = w[i + 3] ?? 1;
  const broadside = 1 - yaw * yaw;
  const cx =
    yaw * ((w[i + 4] ?? 0) + a * x + c * y) + from * lag * 116 * broadside;
  const cy = (w[i + 5] ?? 0) + b * x + d * y + 125 + (5 + lag * 29) * broadside;
  const mirror = yaw < 0 ? -1 : 1;
  const angle = lean + (yaw - mirror) * roll;
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  const width = 1 - (1 - PROFILE) * broadside;
  const xx = (cos * a * mirror - sin * b) * width;
  const xy = (sin * a * mirror + cos * b) * width;
  const yx = cos * c * mirror - sin * d;
  const yy = sin * c * mirror + cos * d;
  w[i] = xx;
  w[i + 1] = xy;
  w[i + 2] = yx;
  w[i + 3] = yy;
  const sinLean = -(w[2] ?? 0),
    cosLean = w[3] ?? 1;
  w[i + 4] = cx * cosLean - cy * sinLean - x * xx - y * yx;
  w[i + 5] = cx * sinLean + cy * cosLean - x * xy - y * yy - 125;
  return Math.abs(yaw) / width;
}

// As an edge turns towards the camera its socket travels across the same
// painted surface. Carry a returning shot smoothly through that change.
function project(
  out: Point,
  socket: SocketTable,
  w: Float64Array,
  i: number,
  cx: number,
  cy: number,
  lever: number,
  reach: number,
) {
  const x = lever ? socket.tx : cx + (socket.tx - cx) * reach;
  const y = lever ? cy + (socket.ty - cy) * reach : socket.ty;
  out.x = (w[i + 4] ?? 0) + (w[i] ?? 0) * x + (w[i + 2] ?? 0) * y;
  out.y = (w[i + 5] ?? 0) + (w[i + 1] ?? 0) * x + (w[i + 3] ?? 0) * y;
}

function delay(rig: Rig, slot: number, face: boolean, hand: boolean) {
  if (face) return -0.16;
  if (hand || rig.slots[slot] === 'knuckles') return 0.16;
  return 0.1 * (slot / rig.slots.length - 0.5);
}

// Pass the salute below the grin. The fist goes with the coffin handle
// through the same swing, before projecting its contact point.
function pallbearer(
  rig: Rig,
  slot: number,
  w: Float64Array,
  i: number,
  t: number,
  from: number,
) {
  if (rig.id !== 'blue-bastard') return;
  const part = rig.slots[slot];
  const dip = 4 * t * (1 - t);
  const arc = dip * dip;
  if (part === 'salute') {
    w[i + 4] = (w[i + 4] ?? 0) - from * 52 * arc;
    w[i + 5] = (w[i + 5] ?? 0) + 94 * arc;
  } else if (part === 'knuckles' || part === 'coffin') {
    w[i + 5] = (w[i + 5] ?? 0) + 36 * arc;
  }
}

/** Look over the shoulder first, bank the torso, then swing the weapon around.
 * Signed progress carries the takeoff side even after crossing the pony. @hot
 */
export function bankHeadliner(
  rig: Rig,
  skin: Skin,
  pose: Pose,
  front: Side,
  turn: number,
  aim: Point,
  contact: Point,
) {
  const from = Math.sign(turn);
  const t = Math.abs(turn);
  const start = front === from ? -1 : 1;
  const lean = from * Math.sin(t * Math.PI * 2) * 0.22;
  const eye = rig.sockets.get('bullseye');
  const hand = rig.sockets.get('flank');
  const w = pose.world;
  // Only the solar mount reads the bare root. Its x offset sweeps
  // across the chest while the y axis rolls the full circular face.
  const axis = start * (1 - 2 * ease.smoothstep(t));
  w[2] = -Math.sin(lean);
  w[3] = Math.cos(lean);
  w[0] = axis * w[3];
  w[1] = -axis * w[2];
  w[4] = w[2] * 125;
  w[5] = (w[3] - 1) * 125;
  for (let slot = 0; slot < rig.slotBone.length; slot++) {
    const bone = rig.slotBone[slot] ?? 0;
    const i = bone * POSE_STRIDE;
    const cell = skinAttachment(rig, skin, slot, pose.attachment[slot] ?? -1);
    const lag = delay(rig, slot, eye?.bone === bone, hand?.bone === bone);
    const yaw = start * (1 - 2 * ease.smoothstep(0.5 + (t - 0.5 - lag) / 0.64));
    const lever = blade(rig, slot);
    const x = lever ? 0 : centre(cell, 0);
    const y = centre(cell, 1);
    const reach = swivel(
      w,
      i,
      x,
      y,
      yaw,
      lag,
      from,
      lean,
      bend(rig, pose, bone, lever),
    );
    pallbearer(rig, slot, w, i, t, from);
    if (eye?.bone === bone) project(aim, eye, w, i, x, y, lever, reach);
    if (hand?.bone === bone) project(contact, hand, w, i, x, y, lever, reach);
  }
}
