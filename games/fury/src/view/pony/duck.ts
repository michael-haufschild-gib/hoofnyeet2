import { ease } from '../../../../../packages/core/src/index';
import {
  channelAt,
  type Pose,
  type Rig,
} from '../../../../../packages/rig/src/index';
import { KNOCKOUT_CUES } from '../../content/finish';
import { STEP } from '../../sim/tuning';
import type { FuryState } from '../../sim/types/types';
import { pressTicket } from '../headliners/epitaph';

/** Keep the hind legs playing. Even repeated split kicks cannot lift the head into the press. */
export function duckBelowPress(rig: Rig) {
  const anchors = [
    [channelAt(rig, 'body', 'x'), 0],
    [channelAt(rig, 'body', 'y'), 17],
    [channelAt(rig, 'body', 'rotate'), 0.12],
    [channelAt(rig, 'head', 'y'), 14],
    [channelAt(rig, 'head', 'rotate'), 0.29],
    [channelAt(rig, 'tail', 'rotate'), -0.32],
    [channelAt(rig, 'frontLeg1', 'rotate'), 0],
    [channelAt(rig, 'frontLeg2', 'rotate'), 0],
  ] as const;
  return (s: FuryState, p: Pose) => {
    if (s.phase !== 'clear' || !pressTicket(s)) return false;
    const age = s.time - s.since;
    const down = ease.smoothstep((age - 17 * STEP) / (24 * STEP));
    const up = ease.smoothstep(
      (age - KNOCKOUT_CUES.breakup - 4 * STEP) / (15 * STEP),
    );
    const w = down * (1 - up);
    if (w <= 0) return false;
    for (const [i, delta] of anchors) {
      const target = (rig.setup[i] ?? 0) + delta;
      const from = p.local[i] ?? 0;
      p.local[i] = from + (target - from) * w;
    }
    return true;
  };
}
