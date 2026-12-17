import {
  nextRandom,
  type SimDef,
  type Stream,
  stream,
} from '../../../core/src/index.ts';
import type { SimBot } from '../../src/index.ts';

/**
 * A small sim for the testkit's tests: a walker on a ring of `width` cells
 * picks up coins that a seeded stream places. Each action moves it at once;
 * then the tick advances and a coin under the walker is taken.
 */

/** Step left, step right, or jump `by` cells (wrapping round the ring). */
export type WalkAction = 'left' | 'right' | { readonly jump: number };

/** create's 'start', a 'moved' per action, a 'coin' per coin taken. */
export type WalkEvent =
  | { readonly type: 'start' }
  | { readonly type: 'moved'; readonly to: number }
  | { readonly type: 'coin'; readonly at: number; readonly tick: number };

/** Plain JSON state. */
export interface WalkState {
  tick: number;
  at: number;
  coin: number;
  coins: number;
  moves: number;
  width: number;
  luck: Stream;
}

/** The seed of the coin stream and the ring's size. */
export interface WalkOptions {
  readonly seed: number;
  readonly width: number;
}

function wrap(cell: number, width: number): number {
  return ((cell % width) + width) % width;
}

function stride(action: WalkAction): number {
  if (action === 'left') return -1;
  if (action === 'right') return 1;
  return action.jump;
}

function place(luck: Stream, width: number): number {
  return Math.floor(nextRandom(luck) * width);
}

/** The walk sim at 60 Hz, rules 1. */
export const walkSim: SimDef<WalkState, WalkAction, WalkEvent, WalkOptions> = {
  id: 'walk',
  rules: 1,
  hz: 60,
  create(o, out) {
    const luck = stream(o.seed, 'walk:coin');
    out.push({ type: 'start' });
    const coin = place(luck, o.width);
    return { tick: 0, at: 0, coin, coins: 0, moves: 0, width: o.width, luck };
  },
  step(s, actions, out) {
    for (const action of actions) {
      s.at = wrap(s.at + stride(action), s.width);
      s.moves += 1;
      out.push({ type: 'moved', to: s.at });
    }
    s.tick += 1;
    if (s.at !== s.coin) return;
    s.coins += 1;
    out.push({ type: 'coin', at: s.at, tick: s.tick });
    s.coin = place(s.luck, s.width);
  },
  time: (s) => s.tick / 60,
  summary: (s, events) => ({
    coins: s.coins,
    moves: s.moves,
    at: s.at,
    end: s.tick,
    events: events.length,
    coinTicks: events.flatMap(([tick, ev]) =>
      ev.type === 'coin' ? [tick] : [],
    ),
  }),
};

/** Rules 2 of the walk sim: from tick 200 on, a coin counts twice. */
export const walkSimDoubled: SimDef<
  WalkState,
  WalkAction,
  WalkEvent,
  WalkOptions
> = {
  ...walkSim,
  rules: 2,
  step(s, actions, out) {
    const before = s.coins;
    walkSim.step(s, actions, out);
    if (s.coins > before && s.tick >= 200) s.coins += 1;
  },
};

/**
 * The walk sim with hidden state: a counter outside the state that, at its
 * `at`-th step call, adds a move. One instance stepped by two runs in turn
 * makes them part.
 */
export function leakyWalkSim(
  at: number,
): SimDef<WalkState, WalkAction, WalkEvent, WalkOptions> {
  let calls = 0;
  return {
    ...walkSim,
    step(s, actions, out) {
      walkSim.step(s, actions, out);
      calls += 1;
      if (calls === at) s.moves += 1;
    },
  };
}

/**
 * The walk sim with hidden state that persists across runs: every other
 * state it creates is marked in a WeakSet outside the state, and in a marked
 * state a jump of 4 or more also counts an extra move. Two runs created one
 * after the other part on any log with such a jump, however often they run.
 */
export function markedWalkSim(): SimDef<
  WalkState,
  WalkAction,
  WalkEvent,
  WalkOptions
> {
  const marked = new WeakSet<WalkState>();
  let created = 0;
  return {
    ...walkSim,
    create(o, out) {
      const s = walkSim.create(o, out);
      created += 1;
      if (created % 2 === 0) marked.add(s);
      return s;
    },
    step(s, actions, out) {
      walkSim.step(s, actions, out);
      const far = actions.some((a) => typeof a === 'object' && a.jump >= 4);
      if (far && marked.has(s)) s.moves += 1;
    },
  };
}

/** The walk sim with one extra event at tick `at`; its states stay the walk sim's. */
export function chattyWalkSim(
  at: number,
): SimDef<WalkState, WalkAction, WalkEvent, WalkOptions> {
  return {
    ...walkSim,
    step(s, actions, out) {
      walkSim.step(s, actions, out);
      if (s.tick === at) out.push({ type: 'moved', to: s.at });
    },
  };
}

/** Walks toward the coin one cell a tick, the short way round. */
export const chaser: SimBot<WalkState, WalkAction> = (s) => {
  if (s.at === s.coin) return [];
  const ahead = wrap(s.coin - s.at, s.width);
  return [ahead <= s.width / 2 ? 'right' : 'left'];
};

/** Stops once `count` coins are taken. */
export function coinsTaken(count: number): (s: WalkState) => boolean {
  return (s) => s.coins >= count;
}
