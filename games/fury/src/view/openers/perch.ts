import { ease } from '../../../../../packages/core/src/index';
import { PERCH } from '../../sim/combat/blast';
import { STRIKE } from '../../sim/tuning';

/** Fraction of the boss's natural size lost to the depth of the phone perch. @hot */
export function perchPull(span: number) {
  return 0.26 * ease.smoothstep((390 - span) / 100);
}

/** Distance to centre inside a posed actor, even on the first frame after rotation. @hot */
export function stageHalf(span: number) {
  return PERCH - STRIKE + STRIKE / (1 - perchPull(span));
}
