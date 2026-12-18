import type { ViewportInfo } from '../../../packages/core/src/index';
import type { ActionMap, ZoneRect } from '../../../packages/platform/src/index';
import type { FuryAction } from './sim/def';

/** The left (0) or right (1) half of the screen, whichever way it is turned. */
function half(side: 0 | 1) {
  return (v: ViewportInfo): ZoneRect => {
    const width = v.width / 2;
    return [side * width, 0, width, v.height];
  };
}

/**
 * Fury's two buttons: A, F and the left arrow kick left (HOOF), D, J and
 * the right arrow kick right (YEET), and a press on either half of the
 * screen kicks that side, each finger on its own. The pads are drawn inside
 * their halves (games/fury/src/view/pads.ts), so a thumb on a pad always
 * lands in its zone.
 */
export const FURY_INPUT: ActionMap<FuryAction> = {
  keys: {
    KeyA: 'L',
    KeyF: 'L',
    ArrowLeft: 'L',
    KeyD: 'R',
    KeyJ: 'R',
    ArrowRight: 'R',
  },
  zones: [
    { action: 'L', rect: half(0) },
    { action: 'R', rect: half(1) },
  ],
};
