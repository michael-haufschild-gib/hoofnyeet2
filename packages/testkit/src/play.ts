/**
 * Headless play: a sim driven by a bot from create to a stop condition,
 * recorded as an InputLog on the way, the same log the Runner would have
 * written live.
 */

import {
  type InputLog,
  InputLogRecorder,
  type SimDef,
  type SummaryValue,
  type TickEvent,
} from '../../core/src/index.ts';

/**
 * Decides, right after create (tick 0) and after every step, the actions
 * the next step applies; they are logged at tick + 1, as InputLog format 1
 * logs an action at the step that applies it. It reads the state and never
 * changes it: only the sim's step does, or the log would not replay.
 */
export type SimBot<S, A> = (s: S, tick: number) => readonly A[];

/** How playSim runs a sim. */
export interface PlayOptions<S, A, E, O> {
  /** What sim.create is given; must be JSON data, as the log header holds it. */
  readonly options: O;
  readonly bot: SimBot<S, A>;
  /**
   * Checked after every step with the events it raised; the run ends after
   * the first step for which it holds. Without it the run lasts maxTicks.
   */
  readonly until?: (s: S, tick: number, events: readonly E[]) => boolean;
  /** The most steps the run takes; a run that gets there ends with 'maxTicks'. */
  readonly maxTicks: number;
  /** Informational log header field (library versions and the like). */
  readonly engine?: Readonly<Record<string, string>>;
}

/** A finished headless run. */
export interface PlayedSim<S, A, E, O> {
  /** The run as an InputLog, its checks taken as the Runner takes them. */
  readonly log: InputLog<A, O>;
  readonly state: S;
  /** Every event with the tick that raised it; create's are tick 0's. */
  readonly events: readonly TickEvent<E>[];
  readonly summary: Readonly<Record<string, SummaryValue>>;
  /** 'until' when the stop condition held, 'maxTicks' when the run hit the cap. */
  readonly ended: 'until' | 'maxTicks';
}

/**
 * Creates `sim` from `o.options` and steps it, each step applying what the
 * bot decided after the one before, until `o.until` holds or `o.maxTicks`
 * steps are done. The log it returns replays through @kiln/core#replay to
 * the same state, checks and summary.
 */
export function playSim<S, A, E extends { readonly type: string }, O>(
  sim: SimDef<S, A, E, O>,
  o: PlayOptions<S, A, E, O>,
): PlayedSim<S, A, E, O> {
  const out: E[] = [];
  const state = sim.create(o.options, out);
  const recorder = new InputLogRecorder<A, O>(
    sim,
    o.options,
    state,
    out,
    o.engine,
  );
  const events: TickEvent<E>[] = out.map((event) => [0, event]);
  let ended: PlayedSim<S, A, E, O>['ended'] = 'maxTicks';
  for (let tick = 1; tick <= o.maxTicks; tick += 1) {
    const actions = [...o.bot(state, tick - 1)];
    for (const action of actions) recorder.input(tick, action);
    out.length = 0;
    sim.step(state, actions, out);
    for (const event of out) events.push([tick, event]);
    recorder.stepped(tick, state, out);
    if (o.until?.(state, tick, out) === true) {
      ended = 'until';
      break;
    }
  }
  const summary = sim.summary(state, events);
  return { log: recorder.log(), state, events, summary, ended };
}
