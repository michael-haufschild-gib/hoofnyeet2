import type { Curve, Timeline } from '../../../../../packages/rig/src/index';
import { SWING } from '../pony-keys';

/** Fold a prop around its hinge or compress soft tissue at the point of impact. */
export function stretch(
  bone: string,
  kind: 'scaleX' | 'scaleY',
  ...keys: (readonly [time: number, factor: number, curve?: Curve])[]
): Timeline {
  return {
    bone,
    kind,
    keys: keys.map(([t, v, curve = SWING]) => ({ t, v, curve })),
  };
}
