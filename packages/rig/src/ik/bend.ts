/**
 * Two-bone IK: the turns that put a pair's tip on a target. foldAt (in
 * fold.ts) finds how far the second bone folds against the first for the
 * target's distance; the second bone turns to that fold and the first
 * turns the pair's reach onto the target.
 */

import { dmath } from '@kiln/core';
import { POSE_STRIDE } from '../pose.ts';
import type { IkTable, Rig } from '../rig.ts';
import { FOLD, foldAt } from './fold.ts';
import {
  aim,
  angleOf,
  COLLAPSED,
  collapsed,
  cosOf,
  read,
  sinOf,
  turnToward,
} from './turn.ts';

/**
 * Bends a pair so its tip lands on (dx, dy) from the first bone's origin,
 * in the first bone's parent's axes, by `mix`. The second bone's reach is
 * its length along its own sheared x axis, turned by its rotation; the fold
 * sets |K (c + u)| to the distance, or to the nearest reach the pair has,
 * then the first bone turns K (c + u) onto the target. A pair whose offset
 * or reach has no length only aims, and a collapsed K leaves the pair as it
 * is. @hot
 */
export function bendTwo(
  r: Rig,
  local: Float64Array,
  ik: IkTable,
  dx: number,
  dy: number,
  mix: number,
): void {
  const o1 = ik.first * POSE_STRIDE;
  const o2 = ik.second * POSE_STRIDE;
  const ka = cosOf(read(local, o1 + 5)) * read(local, o1 + 3);
  const kb = sinOf(read(local, o1 + 5)) * read(local, o1 + 3);
  const kd = read(local, o1 + 4);
  if (Math.abs(ka * kd) < COLLAPSED) return;
  const reach = read(r.length, ik.second) * read(local, o2 + 3);
  const tilt = read(local, o2 + 5) + (reach < 0 ? Math.PI : 0);
  const cx = read(local, o2);
  const cy = read(local, o2 + 1);
  const l2 = Math.abs(reach);
  if (collapsed(cx, cy) || l2 < COLLAPSED) {
    const phi = read(local, o2 + 2) + tilt;
    const ux = l2 * cosOf(phi);
    const uy = l2 * sinOf(phi);
    aim(
      local,
      o1,
      ka * (cx + ux),
      kb * (cx + ux) + kd * (cy + uy),
      dx,
      dy,
      mix,
    );
    return;
  }
  const side = ik.bend * Math.sign(ka * kd) > 0 ? 1 : -1;
  FOLD[0] = ka;
  FOLD[1] = kb;
  FOLD[2] = kd;
  FOLD[3] = cx;
  FOLD[4] = cy;
  FOLD[5] = l2;
  FOLD[6] = side;
  FOLD[7] = dx * dx + dy * dy;
  foldAt();
  const h = read(FOLD, 8);
  const tau = h > 1 ? 2 - h : h;
  const q = 1 + tau * tau;
  const cos = ((h > 1 ? -1 : 1) * (1 - tau * tau)) / q;
  const sin = (side * 2 * tau) / q;
  const turn = 2 * dmath.atan2(tau, 1);
  const fold = h > 1 ? Math.PI - turn : turn;
  turnToward(local, o2, angleOf(cx, cy) + side * fold - tilt, mix);
  const lc = Math.sqrt(cx * cx + cy * cy);
  const ux = (l2 * (cx * cos - cy * sin)) / lc;
  const uy = (l2 * (cy * cos + cx * sin)) / lc;
  aim(local, o1, ka * (cx + ux), kb * (cx + ux) + kd * (cy + uy), dx, dy, mix);
}
