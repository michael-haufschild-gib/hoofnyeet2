import type { ViewportInfo } from '../../../packages/core/src/index';
import type {
  ActionMap,
  ActionZone,
  ZoneRect,
} from '../../../packages/platform/src/index';
import { furyControls, type FuryButton } from './controls';
import type { FuryAction } from './sim/def';

/** The left (0) or right (1) half of the screen, whichever way it is turned. */
function half(side: 0 | 1) {
  return (v: ViewportInfo): ZoneRect => {
    const width = v.width / 2;
    return [side * width, 0, width, v.height];
  };
}

function pad(action: FuryButton): ActionZone<FuryButton> {
  return {
    action,
    mousePrimary: true,
    rect(view) {
      const { x, y, w, h } = furyControls(view).pads[action];
      return [x, y, w, h];
    },
  };
}

/**
 * Anywhere in the fight, left and right clicks kick their own sides and the
 * wheel button spends the special. Primary clicks also press drawn controls.
 * Fingers and pens can use the whole half-screen behind each kick button.
 */
export const FURY_INPUT: ActionMap<FuryAction> = {
  keys: {
    KeyA: 'L',
    KeyF: 'L',
    ArrowLeft: 'L',
    KeyD: 'R',
    KeyJ: 'R',
    KeyS: 'R',
    ArrowRight: 'R',
    KeyW: 'S',
    ArrowUp: 'S',
  },
  mouse: { 0: 'L', 1: 'S', 2: 'R' },
  zones: [
    pad('S'),
    pad('L'),
    pad('R'),
    { action: 'L', rect: half(0) },
    { action: 'R', rect: half(1) },
  ],
};
