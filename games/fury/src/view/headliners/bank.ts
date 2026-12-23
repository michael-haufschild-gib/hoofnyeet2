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
const LEAD = -0.16;

// Measured from the studs to the middle feather and the red mallet head.
// The wings fold up and the hammer swings down through the mirrored pose.
const FOLD = Math.atan2(139 * PROFILE, 30);
const SWEEP = Math.PI / 2 + Math.atan2(131, 128 * PROFILE);

// From the pianist's elbow (32,79) to his middle fingertip (248,166).
const FINGERS = Math.atan2(216 * PROFILE, 87);

function pivotAngle(rig: Rig, slot: number) {
  if (rig.id === 'pianomancer' && rig.slots[slot] === 'hand') return FINGERS;
  if (rig.id !== 'early-bird') return 0;
  switch (rig.slots[slot]) {
    case 'hammer':
      return SWEEP;
    case 'wing':
      return -FOLD;
    case 'far':
      return FOLD;
    default:
      return 0;
  }
}

// The two long-handled props swing tip-first. The saucer's rim is already
// pitched in the painting, so level that edge rather than the atlas cell.
function blade(rig: Rig, slot: number) {
  const name = rig.slots[slot];
  if (rig.id === 'concession' && name === 'near') return -1;
  if (rig.id === 'blue-bastard' && name === 'coffin') return 1;
  return 0;
}

function centre(cell: Attachment | null, axis: 0 | 1, pinned: number) {
  if (pinned || cell?.type !== 'region') return 0;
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
  return levelEdge(rig, bone, tilt, rest);
}

function levelEdge(rig: Rig, bone: number, tilt: number, rest: number) {
  if (rig.id === 'pianomancer' && rig.bones[bone] === 'lid')
    return tilt + Math.atan2(12, 253 * PROFILE);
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
  socket: SocketTable | undefined,
  w: Float64Array,
  i: number,
  cx: number,
  cy: number,
  lever: number,
  reach: number,
) {
  if (!socket || socket.bone * POSE_STRIDE !== i) return;
  const x = lever ? socket.tx : cx + (socket.tx - cx) * reach;
  const y = lever ? cy + (socket.ty - cy) * reach : socket.ty;
  out.x = (w[i + 4] ?? 0) + (w[i] ?? 0) * x + (w[i + 2] ?? 0) * y;
  out.y = (w[i + 5] ?? 0) + (w[i + 1] ?? 0) * x + (w[i + 3] ?? 0) * y;
}

function delay(
  rig: Rig,
  slot: number,
  face: boolean,
  hand: boolean,
  hinge: number,
) {
  if (hinge) return 0;
  // The lid and case turn as one, even with the lid wide open.
  if (rig.id === 'pianomancer' && rig.slots[slot] === 'lid') return -0.05;
  if (face || (rig.id === 'ray-de-plume' && rig.slots[slot] === 'shade'))
    return LEAD;
  if (hand || rig.slots[slot] === 'knuckles') return 0.16;
  return 0.1 * (slot / rig.slots.length - 0.5);
}

// Lift the elbow behind the jaw while the long fingers sweep the keyboard.
// The lid hinge follows the same point on the wood even as it foreshortens.
function pianoTurn(rig: Rig, pose: Pose, bone: number, yaw: number) {
  if (rig.id !== 'pianomancer') return;
  const w = pose.world;
  const i = bone * POSE_STRIDE;
  if (rig.bones[bone] === 'hand')
    w[i + 5] = (w[i + 5] ?? 0) - 36 * (1 - yaw * yaw);
  if (rig.bones[bone] !== 'lid') return;
  const p = (rig.parent[bone] ?? 0) * POSE_STRIDE;
  mount(pose, i, p);
}

// Project both painted bolts onto their moving joints. The shaft shortens
// into depth while the spring keeps its thickness.
function springLink(
  w: Float64Array,
  i: number,
  length: number,
  mirror: number,
  x: number,
  y: number,
  endX: number,
  endY: number,
) {
  const a = (x - endX) / length;
  const b = (y - endY) / length;
  const height = mirror / Math.max(0.01, Math.sqrt(a * a + b * b));
  w[i] = a;
  w[i + 1] = b;
  w[i + 2] = -b * height;
  w[i + 3] = a * height;
  w[i + 4] = x;
  w[i + 5] = y;
}

function mount(pose: Pose, child: number, parent: number) {
  const w = pose.world;
  const x = pose.local[child + LOCAL_OFFSET.x] ?? 0;
  const y = pose.local[child + LOCAL_OFFSET.y] ?? 0;
  w[child + 4] =
    (w[parent + 4] ?? 0) + x * (w[parent] ?? 0) + y * (w[parent + 2] ?? 0);
  w[child + 5] =
    (w[parent + 5] ?? 0) + x * (w[parent + 1] ?? 0) + y * (w[parent + 3] ?? 0);
}

// The screw is the free end of the arm. Keep the bulb on the original
// return-shot trajectory and slide the shade over its moving socket.
function fitShade(pose: Pose, cap: number, lamp: number, head: number) {
  const w = pose.world;
  const reach = Math.abs(head) / (PROFILE + (1 - PROFILE) * head * head);
  const x = (pose.local[lamp + LOCAL_OFFSET.x] ?? 0) * reach;
  const y = pose.local[lamp + LOCAL_OFFSET.y] ?? 0;
  w[cap + 4] = (w[lamp + 4] ?? 0) - x * (w[cap] ?? 0) - y * (w[cap + 2] ?? 0);
  w[cap + 5] =
    (w[lamp + 5] ?? 0) - x * (w[cap + 1] ?? 0) - y * (w[cap + 3] ?? 0);
}

// The flash hides the bulb but the socket still has the same depth.
// Restore its projected offset on the shade alone, leaving aim untouched.
function hiddenSocket(
  rig: Rig,
  skin: Skin,
  pose: Pose,
  cap: number,
  i: number,
  yaw: number,
) {
  const slot = rig.slotIndex.get('chick') ?? -1;
  if ((pose.attachment[slot] ?? -1) >= 0) return;
  const bulb = skinAttachment(rig, skin, slot, rig.setupAttachment[slot] ?? -1);
  const depth = centre(bulb, 1, 0);
  const angle = bend(rig, pose, i / POSE_STRIDE, 0);
  const x = -Math.sin(angle) * yaw,
    y = Math.cos(angle);
  const w = pose.world;
  const c = w[3] ?? 1,
    s = w[2] ?? 0;
  w[cap + 4] = (w[cap + 4] ?? 0) + depth * (x * c + y * s - (w[i + 2] ?? 0));
  w[cap + 5] = (w[cap + 5] ?? 0) + depth * (y * c - x * s - (w[i + 3] ?? 0));
}

function rayLink(rig: Rig, slot: number) {
  if (rig.id !== 'ray-de-plume') return false;
  return rig.slots[slot] === 'elbow' || rig.slots[slot] === 'wrist';
}

function lampTurn(rig: Rig, skin: Skin, pose: Pose, yaw: number, head: number) {
  const lower = (rig.boneIndex.get('elbow') ?? 0) * POSE_STRIDE;
  const upper = (rig.boneIndex.get('wrist') ?? 0) * POSE_STRIDE;
  const cap = (rig.boneIndex.get('shade') ?? 0) * POSE_STRIDE;
  const lamp = (rig.boneIndex.get('chick') ?? 0) * POSE_STRIDE;
  const base = (rig.boneIndex.get('iron') ?? 0) * POSE_STRIDE;
  const ash = (rig.boneIndex.get('ash') ?? 0) * POSE_STRIDE;
  mount(pose, lower, base);
  fitShade(pose, cap, lamp, head);
  hiddenSocket(rig, skin, pose, cap, lamp, head);
  mount(pose, ash, cap);
  fold(pose, lower, upper, cap, yaw);
}

// Fold the two springs around one bolt. Measure its position along
// the base-to-shade line in the original pose. Only its perpendicular
// offset crosses that line as the lamp turns edge-on.
function fold(
  pose: Pose,
  lower: number,
  upper: number,
  cap: number,
  yaw: number,
) {
  const span = Math.max(1, -(pose.local[upper + LOCAL_OFFSET.x] ?? 0));
  const reach = Math.max(1, -(pose.local[cap + LOCAL_OFFSET.x] ?? 0));
  const angle = pose.local[upper + LOCAL_OFFSET.rotate] ?? 0;
  const x = span + reach * Math.cos(angle),
    y = reach * Math.sin(angle);
  const scale = span / Math.max(1, x * x + y * y);
  const along = x * scale,
    bend = -y * scale * yaw;
  const mirror = yaw < 0 ? -1 : 1;
  const w = pose.world;
  const ax = w[lower + 4] ?? 0,
    ay = w[lower + 5] ?? 0;
  const cx = w[cap + 4] ?? 0,
    cy = w[cap + 5] ?? 0;
  const dx = cx - ax,
    dy = cy - ay;
  const bx = ax + along * dx - bend * dy,
    by = ay + along * dy + bend * dx;
  springLink(w, lower, span, mirror, ax, ay, bx, by);
  springLink(w, upper, reach, mirror, bx, by, cx, cy);
}

function facing(start: number, t: number, lag: number) {
  return start * (1 - 2 * ease.smoothstep(0.5 + (t - 0.5 - lag) / 0.64));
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
    if (rayLink(rig, slot)) continue;
    const bone = rig.slotBone[slot] ?? 0;
    const i = bone * POSE_STRIDE;
    const cell = skinAttachment(rig, skin, slot, pose.attachment[slot] ?? -1);
    const hinge = pivotAngle(rig, slot);
    const lag = delay(
      rig,
      slot,
      eye?.bone === bone,
      hand?.bone === bone,
      hinge,
    );
    const yaw = facing(start, t, lag);
    const lever = blade(rig, slot);
    const x = centre(cell, 0, lever || hinge);
    const y = centre(cell, 1, hinge);
    const reach = swivel(
      w,
      i,
      x,
      y,
      yaw,
      lag,
      from,
      lean,
      bend(rig, pose, bone, lever) - hinge,
    );
    pianoTurn(rig, pose, bone, yaw);
    pallbearer(rig, slot, w, i, t, from);
    project(aim, eye, w, i, x, y, lever, reach);
    project(contact, hand, w, i, x, y, lever, reach);
  }
  if (rig.id === 'ray-de-plume')
    lampTurn(rig, skin, pose, axis, facing(start, t, LEAD));
}
