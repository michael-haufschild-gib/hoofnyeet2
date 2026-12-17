/**
 * Generated input logs for property tests: fast-check draws a plan (the
 * options and, per input, the ticks since the previous one and the action)
 * and arb.log plays it into a valid InputLog of the sim.
 */

import {
  CHECK_EVERY,
  type InputLog,
  type SimDef,
} from '../../core/src/index.ts';
import { playSim } from './play.ts';

/** A run before it is played: its options and inputs as [gap in ticks, action]. */
export interface LogPlan<A, O> {
  readonly options: O;
  /**
   * The first input lands at tick 1 + gap, every later one `gap` ticks after
   * the one before (0: in the same tick, applied in order).
   */
  readonly inputs: readonly (readonly [gap: number, action: A])[];
}

/** What arb.log adds after the plan's last input. */
export interface LogShape {
  /** Ticks stepped past the last input; default CHECK_EVERY, so its effect is checked. */
  readonly tail?: number;
}

/** Throws unless `value` is a whole number of ticks. */
function tickCount(value: number, what: string): number {
  if (!Number.isSafeInteger(value) || value < 0)
    throw new RangeError(`[AGENT FIX]: arb.log ${what}, not ${value}.`);
  return value;
}

/** The plan's inputs by the tick that applies them, and the last such tick (0 for none). */
function schedule<A>(inputs: LogPlan<A, unknown>['inputs']): {
  due: Map<number, A[]>;
  last: number;
} {
  const due = new Map<number, A[]>();
  let tick = 1;
  for (const [gap, action] of inputs) {
    tick += tickCount(gap, 'gaps are tick counts (fc.nat())');
    const list = due.get(tick) ?? [];
    list.push(action);
    due.set(tick, list);
  }
  return { due, last: inputs.length > 0 ? tick : 0 };
}

/**
 * Property-test generators. testkit leaves fast-check to the test: map a
 * drawn plan through them, as in
 * `fc.record({ options, inputs: fc.array(fc.tuple(fc.nat({ max: 90 }), action)) }).map(arb.log(sim))`,
 * and fast-check still shrinks the plan.
 */
export const arb = {
  /**
   * Plays a plan through `sim` with playSim into the InputLog the Runner
   * would have recorded: inputs at their ticks, checks every CHECK_EVERY
   * ticks, `end` = the last input's tick + tail.
   */
  log<S, A, E extends { readonly type: string }, O>(
    sim: SimDef<S, A, E, O>,
    shape: LogShape = {},
  ): (plan: LogPlan<A, O>) => InputLog<A, O> {
    const tail = tickCount(
      shape.tail ?? CHECK_EVERY,
      'tail must be a tick count',
    );
    return (plan) => {
      const { due, last } = schedule(plan.inputs);
      return playSim(sim, {
        options: plan.options,
        bot: (_s, at) => due.get(at + 1) ?? [],
        maxTicks: last + tail,
      }).log;
    };
  },
};
