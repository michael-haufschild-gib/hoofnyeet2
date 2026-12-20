import { expect, test } from '@playwright/test';
import {
  channelAt,
  createPose,
  setupPose,
} from '../../../../packages/rig/src/index';
import { type PonyKick, ponyPoseLayer } from '../../src/rigs/pony-layer';
import { applyFury, type FuryAction } from '../../src/sim/def';
import type { FuryOptions } from '../../src/sim/fresh';
import { createFury, stepFury } from '../../src/sim/sim';
import type { Checkpoint, FuryEvent, Phase } from '../../src/sim/types/types';
import { kickStrength } from '../../src/view/pony/extras';
import { PonyMoves } from '../../src/view/pony/moves';
import { compiledPony } from '../rigs/compiled-pony';
import { type FuryBot, perfectBot } from '../support/fury-bot';

/**
 * What starts each of the pony's moves, page-free: PonyMoves is fed the
 * sim's runs on every tick, as PonyView feeds it on every frame, and each
 * stance and act is held to the ticks the sim calls for it. The ticks are
 * the ones games/fury/tests/browser/pony-moves.spec.ts photographs the
 * moves at.
 */

const SEED = 11;

/** The pony rig PonyView draws. */
const PONY_RIG = compiledPony();

/** What PonyMoves plays at one tick of a run, beside what the sim did there. */
interface MovesAt {
  readonly step: number;
  readonly phase: Phase;
  readonly combo: number;
  readonly raging: boolean;
  readonly events: readonly FuryEvent['type'][];
  readonly stance: PonyMoves['stance'];
  readonly act: PonyMoves['act'];
}

/** A player who taps nothing but `taps`, each on the step its tick names. */
function tapping(taps: readonly [tick: number, tap: 'L' | 'R'][]): FuryBot {
  return (s, act) => {
    for (const [tick, tap] of taps) if (tick === s.step + 1) act(tap);
  };
}

/** A player who stands there and takes it. */
const standing: FuryBot = () => {};

/**
 * PonyMoves fed a run from `options` on every tick to `last` (or death),
 * with `play` acting after each step as a bot does and each hit stamped
 * with its tick's time; one entry per tick, indexed by tick.
 */
function movesAlong(options: FuryOptions, play: FuryBot, last: number) {
  const s = createFury(options);
  const moves = new PonyMoves(PONY_RIG);
  const act = (action: FuryAction) => applyFury(s, action);
  const timeline: MovesAt[] = [];
  let hitAt: number | null = null;
  for (;;) {
    moves.update(s, hitAt);
    timeline.push({
      step: s.step,
      phase: s.phase,
      combo: s.tally.combo,
      raging: s.time < s.meter.until,
      events: s.events.map((ev) => ev.type),
      stance: moves.stance,
      act: moves.act,
    });
    if (s.step >= last || s.phase === 'dead') return timeline;
    s.events.length = 0;
    play(s, act);
    stepFury(s);
    if (s.events.some((ev) => ev.type === 'hurt')) hitAt = s.time;
  }
}

/** The ticks of `timeline` on which `act` starts. */
function startsOf(timeline: readonly MovesAt[], act: MovesAt['act']) {
  return timeline
    .filter((at, tick) => at.act === act && timeline[tick - 1]?.act !== act)
    .map((at) => at.step);
}

/** The runs of ticks of `timeline` that `holds` holds on, as their first and last ticks. */
function spans(timeline: readonly MovesAt[], holds: (at: MovesAt) => boolean) {
  const found: [first: number, last: number][] = [];
  for (const at of timeline) {
    if (!holds(at)) continue;
    const open = found.at(-1);
    if (open !== undefined && open[1] === at.step - 1) open[1] = at.step;
    else found.push([at.step, at.step]);
  }
  return found;
}

/** Turns of the pony's tail the rig's live layer adds for a kick `since` s ago. */
function tailSwing(since: number) {
  const layer = ponyPoseLayer(PONY_RIG);
  const tail = channelAt(PONY_RIG, 'tail', 'rotate');
  const pose = createPose(PONY_RIG);
  const turn = (kick: PonyKick | null) => {
    setupPose(PONY_RIG, pose);
    layer(PONY_RIG, pose, {
      time: since,
      kick,
      hitAt: null,
      rampage: false,
      swagger: 0,
      cool: false,
      lastHeart: false,
    });
    return pose.local[tail] ?? 0;
  };
  return turn({ at: 0, grade: 'good', y: 0 }) - turn(null);
}

test('PonyMoves on seed 11 tapped at ticks 150, 166 and 182 still breathes after two whiffs, turns dizzy on the third and breathes again on tick 482, 2.5 s after it', () => {
  const whiffs = tapping([
    [150, 'L'],
    [166, 'R'],
    [182, 'L'],
  ]);
  const timeline = movesAlong({ seed: SEED }, whiffs, 600);
  const stances = [166, 181, 182, 481, 482].map((tick) => [
    tick,
    timeline[tick]?.stance,
  ]);
  expect(stances).toEqual([
    [166, 'breathe'],
    [181, 'breathe'],
    [182, 'dizzy'],
    [481, 'dizzy'],
    [482, 'breathe'],
  ]);
  expect(spans(timeline, (at) => at.stance === 'dizzy')).toEqual([[182, 481]]);
});

test('PonyMoves on seed 11 left standing staggers for 0.8 s from the tick of each hit, breathes on two hearts and slumps exhausted from the hit that leaves it one', () => {
  const timeline = movesAlong({ seed: SEED }, standing, 1000);
  const hits = timeline.filter((at) => at.events.includes('hurt'));
  expect(hits.map((at) => [at.step, at.stance])).toEqual([
    [568, 'breathe'],
    [768, 'exhausted'],
    [968, 'exhausted'],
  ]);
  expect(spans(timeline, (at) => at.act === 'stagger')).toEqual([
    [568, 664],
    [768, 864],
    [968, 968],
  ]);
  expect(spans(timeline, (at) => at.stance === 'exhausted')).toEqual([
    [768, 968],
  ]);
});

/** The second tap whiffs as the doughnut recoils. The rebuilt combo reaches 25 at the carnival. */
let perfectRun: readonly MovesAt[] | null = null;
function perfectTimeline() {
  perfectRun ??= movesAlong({ seed: SEED }, perfectBot, 11350);
  return perfectRun;
}

test("PonyMoves on the perfect bot's seed 11 run taunts for 1.4 s from exactly the ticks the sim calls out a combo, even when two same-tick kicks take the combo from 9 to 11", () => {
  const timeline = perfectTimeline();
  const callouts = timeline.filter((at) => at.events.includes('combo'));
  expect(startsOf(timeline, 'taunt')).toEqual(callouts.map((at) => at.step));
  expect(
    callouts.map((at) => [at.step, timeline[at.step - 1]?.combo, at.combo]),
  ).toEqual([
    [2701, 9, 11],
    [6380, 9, 10],
    [8936, 24, 25],
  ]);
  expect(spans(timeline, (at) => at.act === 'taunt')).toEqual([
    [2701, 2869],
    [6380, 6548],
    [8936, 9104],
  ]);
});

test("PonyMoves on the perfect bot's seed 11 run rears in victory when each boss bursts and gallops on exactly the ticks it travels to the next world", () => {
  const timeline = perfectTimeline();
  const clears = spans(timeline, (at) => at.phase === 'clear');
  expect(startsOf(timeline, 'victory')).toEqual(
    clears.map(([first]) => first + 60),
  );
  expect(spans(timeline, (at) => at.act === 'victory')).toEqual([
    [3350, 3566],
    [7315, 7531],
    [10762, 10978],
  ]);
  const gallop = spans(timeline, (at) => at.stance === 'gallop');
  expect(gallop).toEqual(spans(timeline, (at) => at.phase === 'travel'));
  expect(gallop).toEqual([
    [3705, 3919],
    [7670, 7884],
    [11117, 11331],
  ]);
});

test("PonyMoves on the perfect bot's saved seed 1 run at its seventh world, with half a bar and Boiling Point, stands in the rampage stance for all eight seconds of Rampage", () => {
  const tally = createFury({ seed: 1 }).tally;
  const resume: Checkpoint = {
    seed: 1,
    stop: 6,
    tries: 0,
    perks: ['teapot'],
    rage: 0.5,
    tally,
  };
  const timeline = movesAlong({ seed: 1, resume, feats: [] }, perfectBot, 4200);
  const stance = spans(timeline, (at) => at.stance === 'rampage');
  expect(stance).toEqual(spans(timeline, (at) => at.raging));
  const switches = timeline
    .filter((at) => at.events.includes('rampage'))
    .map((at) => at.step);
  const ignition = 1201;
  const expiry = ignition + 8 * 120;
  expect(switches).toEqual([ignition, expiry]);
  expect(stance).toEqual([[ignition, expiry - 1]]);
});

test("kickStrength on seed 11 tapped at tick 150 is 1 on that very step, and follows the swing the rig's live layer gives the tail from impact until the kick settles", () => {
  const s = createFury({ seed: SEED });
  while (s.step < 149) stepFury(s);
  applyFury(s, 'L');
  stepFury(s);
  expect([s.step, kickStrength(s.time, s.pony.lastKick.at)]).toEqual([150, 1]);
  const sinces = [0, 0.04, 0.07, 0.1, 0.15, 0.2, 0.25, 0.29, 0.3, 0.31, 0.5];
  const full = tailSwing(0);
  const gaps = sinces.map((since) =>
    Math.abs(tailSwing(since) / full - kickStrength(since, 0)),
  );
  expect(Math.max(...gaps)).toBeLessThan(1e-9);
  expect([0.04, 0.31].map((since) => kickStrength(since, 0))).toEqual([1, 0]);
});
