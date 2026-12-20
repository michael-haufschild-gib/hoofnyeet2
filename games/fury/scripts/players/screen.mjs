import { specialReady } from '../../src/sim/combat/charge.ts';
import { strikeBeat } from '../../src/sim/combat/kick.ts';
import { STRIKE_CUE } from '../../src/sim/combat/carry.ts';
import {
  DEMOLITION_GO,
  demolitionResult,
  exposedSide,
} from '../../src/sim/demolition.ts';
import { powerCount } from '../../src/sim/types/footwork.ts';
import { coverGuide } from '../../src/ui/moves/cover.ts';
import { approachesLane } from '../../src/view/players/runway.ts';
import { MOBILE_HZ } from './people.mjs';

// Incoming.arrival and StrikeSpot draw this nearest ring on each pad.
// Expose its time, never the carrier, unseen chart or collision priority.
function arrival(s, e, tick) {
  if (e.kind === 'vip') return;
  const at = strikeBeat(s, e);
  if (at === null) return;
  const offset = at - s.time;
  if (offset > STRIKE_CUE || offset < -0.12) return;
  return tick + Math.round(offset * MOBILE_HZ) - 1;
}

function rings(s, tick) {
  const next = [null, null];
  for (const e of s.enemies) {
    if (e.crossed) continue;
    const due = arrival(s, e, tick);
    if (due === undefined) continue;
    const i = Number(approachesLane(e, 1));
    if (next[i] === null || due < next[i]) next[i] = due;
  }
  return next;
}

/** Project the visible combat HUD, music and command history into a player's observations. */
export function mobileScreen(s, tick, aim, recall = true) {
  const { phase, stop } = s;
  if (phase === 'demolition') {
    const round = s.demolition;
    const side =
      round &&
      s.step - s.levelStep >= DEMOLITION_GO &&
      demolitionResult(round) === 'playing'
        ? exposedSide(round)
        : 0;
    return { phase, stop, side };
  }
  if (phase !== 'wave' && phase !== 'boss') return { phase, stop };
  return {
    phase,
    stop,
    ready: specialReady(s),
    busy: Boolean(s.meter.special),
    beat: s.grid.beat,
    resting: recall
      ? (s.meter.resting?.map((move) => move.code) ?? [])
      : undefined,
    rings: aim ? rings(s, tick) : undefined,
  };
}

/** The level, book and optional Pause tip a player can check at the new door. */
export function mobileDoor(s, guide, unlocked) {
  const { seed, stop } = s;
  const count = powerCount(seed, stop);
  const earned = unlocked ? Math.min(count, unlocked(seed, stop)) : count;
  if (!Number.isInteger(earned) || earned < 0)
    throw new Error('Invalid practice count');
  const page = guide ? coverGuide(s) : undefined;
  const tip = page?.at;
  // Reading the selected page shows its current status, never the other timers.
  const opener =
    guide === 'book' && page && page.rows[tip]?.kind !== 'rest'
      ? tip
      : undefined;
  return { stop, tries: s.checkpoint.tries, earned, tip, opener };
}
