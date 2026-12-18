import { ease } from '../../../../../packages/core/src/index';

/** A joint in the cartoon's drawing plane. */
export interface CelJoint {
  x: number;
  y: number;
  angle: number;
}

/** Follow an attachment, including the parent's turn. */
export function attachAt(
  { x, y, angle }: CelJoint,
  dx: number,
  dy: number,
  turn = 0,
): CelJoint {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return {
    x: x + dx * c - dy * s,
    y: y + dx * s + dy * c,
    angle: angle + turn,
  };
}

/** The left-facing pony is drawn in the reflected half of the stage. */
export function reflectCel({ x, y, angle }: CelJoint): CelJoint {
  return { x: 960 - x, y, angle: -angle };
}

/** SVG alone needs degrees. */
export function placeCel({ x, y, angle }: CelJoint) {
  return `translate(${x} ${y}) rotate(${(angle * 180) / Math.PI})`;
}

/** Normalized entrance or recovery. */
export function poseProgress(t: number, from: number, to: number) {
  return ease.smoothstep((t - from) / (to - from));
}

/** Anticipate, hold, release. Times are absolute so a dropped frame never changes a landing. */
export function holdPose(
  t: number,
  start: number,
  inAt: number,
  outAt: number,
  end: number,
) {
  return poseProgress(t, start, inAt) - poseProgress(t, outAt, end);
}

/** Carry an object between any two joints along a parabolic arc. */
export function tossCel(
  from: CelJoint,
  to: CelJoint,
  u: number,
  height: number,
) {
  return {
    x: from.x + (to.x - from.x) * u,
    y: from.y + (to.y - from.y) * u - 4 * height * u * (1 - u),
    angle: from.angle + (to.angle - from.angle) * u,
  };
}
