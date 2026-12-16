import {
  nextRandom,
  type SimDef,
  type Stream,
  stream,
} from '../../src/index.ts';

/**
 * A small sim for the Runner and log tests. Each step applies its actions,
 * recording the tick that applied each one, then advances: `steps` counts
 * every step, `time` freezes once a 'die' action lands (as Fury's does at
 * death), and a seeded stream in state scores each kick.
 */

/** Kick left, kick right, take an offer, or die (freezing sim time). */
export type TallyAction = 'L' | 'R' | { pick: number } | 'die';

/** create's 'start', one 'applied' per action, and a 'beat' every 50 steps. */
export interface TallyEvent {
  type: 'start' | 'applied' | 'beat';
  tick: number;
}

/** Plain JSON state. */
export interface TallyState {
  steps: number;
  time: number;
  dead: boolean;
  score: number;
  luck: Stream;
  applied: [tick: number, action: TallyAction][];
}

/** Options: the seed of the luck stream. */
export type TallyOptions = { seed: number };

/** The test sim at 120 Hz. */
export const tallySim: SimDef<
  TallyState,
  TallyAction,
  TallyEvent,
  TallyOptions
> = {
  id: 'tally',
  rules: 1,
  hz: 120,
  create(o, out) {
    out.push({ type: 'start', tick: 0 });
    return {
      steps: 0,
      time: 0,
      dead: false,
      score: 0,
      luck: stream(o.seed, 'tally:luck'),
      applied: [],
    };
  },
  step(s, actions, out) {
    const tick = s.steps + 1;
    for (const action of actions) {
      s.applied.push([tick, action]);
      out.push({ type: 'applied', tick });
      if (action === 'die') s.dead = true;
      else if (typeof action === 'string')
        s.score += Math.floor(nextRandom(s.luck) * 100);
      else s.score += action.pick;
    }
    s.steps = tick;
    if (!s.dead) s.time = tick / 120;
    if (tick % 50 === 0) out.push({ type: 'beat', tick });
  },
  time: (s) => s.time,
  summary: (s, events) => ({
    steps: s.steps,
    score: s.score,
    events: events.length,
    applied: s.applied.map(([tick]) => tick),
  }),
};

/** A fresh tally state for `seed`, with the events create raised. */
export function freshTally(seed = 7): {
  state: TallyState;
  created: TallyEvent[];
} {
  const created: TallyEvent[] = [];
  return { state: tallySim.create({ seed }, created), created };
}
