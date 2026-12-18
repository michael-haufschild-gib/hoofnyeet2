import { dmath } from '../../../../packages/core/src/index';
import {
  attachmentAt,
  channelAt,
  IDENTITY_AFFINE,
  type Pose,
  POSE_STRIDE,
  type Rig,
  slotAt,
  solveWorld,
} from '../../../../packages/rig/src/index';
import { PONY_BENT_LENGTH } from './pony';

interface Foot {
  readonly slot: number;
  readonly world: number;
  readonly angle: number;
  readonly length: number;
  readonly turn: number;
}

/** A kick during a butt slam must clear the floor without lifting the bum off it. */
function splay(p: Pose, foot: Foot, length: number, y: number) {
  const a = p.world[foot.world] ?? 0;
  const b = p.world[foot.world + 1] ?? 0;
  const radius = length * Math.sqrt(a * a + b * b);
  const cos = Math.max(-1, Math.min(1, -y / radius));
  const target = foot.turn * dmath.acos(cos);
  const angle = dmath.atan2(-a, b);
  p.local[foot.angle] = (p.local[foot.angle] ?? 0) + target - angle;
}

function footOf(r: Rig, name: string): Foot {
  const slot = slotAt(r, name);
  const bone = r.slotBone[slot] ?? 0;
  return {
    slot,
    world: bone * POSE_STRIDE,
    angle: channelAt(r, name, 'rotate'),
    length: r.length[bone] ?? 0,
    turn: name.startsWith('back') ? 1 : -1,
  };
}

function penetration(p: Pose, foot: Foot, bent: number, seated: boolean) {
  const length =
    p.attachment[foot.slot] === bent ? PONY_BENT_LENGTH : foot.length;
  const y = p.world[foot.world + 5] ?? 0;
  const depth = y + (p.world[foot.world + 1] ?? 0) * length;
  if (depth <= 1) return 0;
  if (seated) splay(p, foot, length, y);
  return depth;
}

/**
 * Combining a stagger, a committed knee and a weight shift can put a sole
 * through the track. Solve once, and only if a foot bears weight, raise
 * the body or open that hip outward so the hoof stops at ground level.
 */
export function ponyGround(r: Rig) {
  const body = channelAt(r, 'body', 'y');
  const bent = attachmentAt(r, 'bentLeg');
  const feet = ['backLeg1', 'backLeg2', 'frontLeg1', 'frontLeg2'].map((name) =>
    footOf(r, name),
  );
  return (p: Pose, seated: boolean) => {
    solveWorld(r, p, IDENTITY_AFFINE);
    let sunk = 0;
    for (const foot of feet)
      sunk = Math.max(sunk, penetration(p, foot, bent, seated));
    if (sunk === 0) return;
    if (!seated) p.local[body] = (p.local[body] ?? 0) - sunk;
    solveWorld(r, p, IDENTITY_AFFINE);
  };
}
