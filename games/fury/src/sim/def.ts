import type { SimDef, TickEvent } from '../../../../packages/core/src/index';
import type { FootAction } from './types/footwork';
import type { FuryOptions } from './fresh';
import { choosePerk, createFury, rerollPerks, stepFury, tapFury } from './sim';
import { RULES, STEP } from './tuning';
import type { FuryEvent, FuryState } from './types/types';

/** A logged input includes overlapping physical presses, solo SPECIAL taps and perk choices. */
export type FuryAction = FootAction | { pick: number } | 'X';

/** Sim steps per second. */
const HZ = Math.round(1 / STEP);

/**
 * What a Fury run amounts to: levels cleared (phase 'clear' events), final
 * score and coins, deaths in the run, the last tick, and for each cleared
 * level the sim seconds from its start (tick 0 or its 'intro') to its clear.
 */
export type FurySummary = {
  stops: number;
  score: number;
  deaths: number;
  coins: number;
  end: number;
  levelSeconds: number[];
};

/** Folds a run's events into its summary. */
export function summarizeFury(
  s: FuryState,
  events: readonly TickEvent<FuryEvent>[],
): FurySummary {
  const levelSeconds: number[] = [];
  let start = 0;
  let deaths = 0;
  for (const [tick, ev] of events) {
    if (ev.type === 'dead') deaths += 1;
    if (ev.type !== 'phase') continue;
    if (ev.phase === 'intro') start = tick;
    if (ev.phase === 'clear') levelSeconds.push((tick - start) / HZ);
  }
  return {
    stops: levelSeconds.length,
    score: s.tally.score,
    deaths,
    coins: s.tally.coins,
    end: s.step,
    levelSeconds,
  };
}

/** Applies one logged action the way the page's controls would. */
export function applyFury(s: FuryState, action: FuryAction) {
  if (action === 'L') tapFury(s, -1);
  else if (action === 'R') tapFury(s, 1);
  else if (action === 'X') rerollPerks(s);
  else if (typeof action === 'object' && 'pick' in action)
    choosePerk(s, action.pick);
  else tapFury(s, action);
}

/** Hands the events `s` has raised to `out`, leaving none in the state. */
function drain(s: FuryState, out: FuryEvent[]) {
  for (const ev of s.events) out.push(ev);
  s.events.length = 0;
}

/**
 * Fury as a @kiln/core SimDef, which the Runner steps live and replay steps
 * from a golden. A step applies its logged actions in order, then
 * stepFury; events reach `out` and never stay in the state, so every check
 * hashes a state with no events in it. Sim time is frozen once the pony is
 * dead, as stepFury no longer advances.
 */
export const furySim: SimDef<FuryState, FuryAction, FuryEvent, FuryOptions> = {
  id: 'fury',
  rules: RULES,
  hz: HZ,
  create(o, out) {
    const s = createFury(o);
    drain(s, out);
    return s;
  },
  step(s, actions, out) {
    for (const action of actions) applyFury(s, action);
    stepFury(s);
    drain(s, out);
  },
  time: (s) => s.time,
  summary: summarizeFury,
};
