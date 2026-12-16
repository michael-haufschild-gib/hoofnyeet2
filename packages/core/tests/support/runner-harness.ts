import {
  type FrameContext,
  InputLogRecorder,
  Runner,
  type StallPolicy,
} from '../../src/index.ts';
import {
  freshTally,
  type TallyAction,
  type TallyState,
  tallySim,
} from './tally-sim.ts';
import { ManualClock } from './testkit.ts';

/** One 60 Hz frame: two ticks of the 120 Hz tally sim. */
export const FRAME = 1 / 60;

/** A Runner on a fresh tally state, recording to a log, on a ManualClock whose wall time starts at 5000 ms. */
export function setup(stall?: StallPolicy) {
  const clock = new ManualClock(5000);
  const { state, created } = freshTally();
  const log = new InputLogRecorder<TallyAction, { seed: number }>(
    tallySim,
    { seed: 7 },
    state,
    created,
  );
  const runner = new Runner(tallySim, state, { clock, stall, log });
  return { clock, runner, state, log };
}

/** What one frame did, copied out of the Runner's reused result. */
export interface Played {
  stepped: number;
  stall: string;
  ctx: FrameContext;
  ticks: number[];
  inFrame: number[];
}

/** One frame, copying out what the reused result held. */
export function play(
  runner: Runner<TallyState, TallyAction, { type: string }>,
): Played {
  const ticks: number[] = [];
  const inFrame: number[] = [];
  const result = runner.frame((tick, _events, _s, index) => {
    ticks.push(tick);
    inFrame.push(index);
  });
  return { ...result, ctx: { ...result.ctx }, ticks, inFrame };
}

/** The wall ms at which `clock` reads `t` seconds (for a running clock). */
export function msAt(clock: ManualClock, t: number): number {
  return clock.ms + (t - clock.now()) * 1000;
}
