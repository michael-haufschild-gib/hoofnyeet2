/**
 * The metronome, the testkit's fixture game: a two-lane rhythm game small
 * enough for host and React specs to play whole. Its sim counts beats at
 * 120 Hz; each beat asks for lane 'L' or 'R', drawn from the seed, the level
 * and the beat's number. A tap on the asked lane within METRONOME_WINDOW
 * ticks of the beat hits it, a tap on the other lane misses it, and a beat
 * nobody tapped is missed once its window closes. A tap outside every
 * window is a stray: it raises an event and costs nothing. The level ends
 * when its last beat is decided, and its time stands still from then on.
 */

import { nextRandom, type SimDef, stream } from '../../../core/src/index.ts';
import type { SimBot } from '../play.ts';

/** The metronome's two lanes, also its only actions. */
export type MetronomeLane = 'L' | 'R';

/** Which run to play: the seed draws the lanes, the level (1 or more) keys them too. */
export interface MetronomeOptions {
  readonly seed: number;
  readonly level: number;
}

/** Plain JSON state; the lanes are drawn again from the options, never stored. */
export interface MetronomeState {
  readonly seed: number;
  readonly level: number;
  tick: number;
  /** The beat a tap is for: 0 up to METRONOME_BEATS, when every beat is decided. */
  beat: number;
  hits: number;
  misses: number;
  strays: number;
  /** The tick the level ended on; null while it runs. */
  endedAt: number | null;
}

/** Why a beat was missed: the other lane tapped, or no tap before its window closed. */
export type MissReason = 'wrong' | 'late';

/**
 * create's 'start'; 'beat' on every beat's own tick, hit or not; 'hit',
 * 'miss' and 'stray' as taps and windows decide; 'end' once.
 */
export type MetronomeEvent =
  | { readonly type: 'start'; readonly level: number }
  | {
      readonly type: 'beat';
      readonly beat: number;
      readonly lane: MetronomeLane;
    }
  | {
      readonly type: 'hit';
      readonly beat: number;
      readonly lane: MetronomeLane;
    }
  | { readonly type: 'miss'; readonly beat: number; readonly why: MissReason }
  | { readonly type: 'stray'; readonly lane: MetronomeLane }
  | { readonly type: 'end'; readonly hits: number; readonly misses: number };

/** Ticks per second. */
const HZ = 120;
/** Beats in a level. */
export const METRONOME_BEATS = 8;
/** Ticks from one beat to the next, and from tick 0 to the first: half a second. */
const SPACING = 60;
/** Ticks either side of a beat a tap still hits it: 100 ms. */
export const METRONOME_WINDOW = 12;

/** The tick beat `beat` (from 0) falls on. */
export function metronomeBeatTick(beat: number): number {
  return SPACING * (beat + 1);
}

/** The lane beat `beat` of this run asks for. */
export function metronomeLane(
  s: Pick<MetronomeState, 'seed' | 'level'>,
  beat: number,
): MetronomeLane {
  return nextRandom(stream(s.seed, 'metronome:lane', s.level, beat)) < 0.5
    ? 'L'
    : 'R';
}

/** The beat whose own tick `tick` is, or null between beats. */
function beatOn(tick: number): number | null {
  const beat = tick / SPACING - 1;
  return Number.isInteger(beat) && beat >= 0 && beat < METRONOME_BEATS
    ? beat
    : null;
}

/** Decides the current beat as hit or missed and moves on to the next. */
function decide(
  s: MetronomeState,
  out: MetronomeEvent[],
  event: Extract<MetronomeEvent, { type: 'hit' | 'miss' }>,
): void {
  if (event.type === 'hit') s.hits += 1;
  else s.misses += 1;
  s.beat += 1;
  out.push(event);
}

/** A tap at `tick`: a hit or a miss inside the beat's window, else a stray. */
function tap(
  s: MetronomeState,
  lane: MetronomeLane,
  tick: number,
  out: MetronomeEvent[],
): void {
  const beat = s.beat;
  if (Math.abs(tick - metronomeBeatTick(beat)) > METRONOME_WINDOW) {
    s.strays += 1;
    out.push({ type: 'stray', lane });
  } else if (lane === metronomeLane(s, beat)) {
    decide(s, out, { type: 'hit', beat, lane });
  } else {
    decide(s, out, { type: 'miss', beat, why: 'wrong' });
  }
}

/** Checks a create option: a whole number from `least`. */
function wholeFrom(name: string, value: number, least: number): number {
  if (Number.isSafeInteger(value) && value >= least) return value;
  throw new RangeError(
    `[AGENT FIX]: the metronome's ${name} is ${value}; give a whole number from ${least}.`,
  );
}

/**
 * The metronome's sim, rules 1 at 120 Hz. A tap is judged at the tick the
 * step that applies it reaches, the tick the Runner stamped it with.
 */
export const metronomeSim: SimDef<
  MetronomeState,
  MetronomeLane,
  MetronomeEvent,
  MetronomeOptions
> = {
  id: 'metronome',
  rules: 1,
  hz: HZ,
  create(o, out) {
    const level = wholeFrom('level', o.level, 1);
    out.push({ type: 'start', level });
    return {
      seed: wholeFrom('seed', o.seed, 0),
      level,
      tick: 0,
      beat: 0,
      hits: 0,
      misses: 0,
      strays: 0,
      endedAt: null,
    };
  },
  step(s, actions, out) {
    const tick = s.tick + 1;
    s.tick = tick;
    if (s.endedAt !== null) return;
    for (const lane of actions)
      if (s.beat < METRONOME_BEATS) tap(s, lane, tick, out);
    const beat = beatOn(tick);
    if (beat !== null)
      out.push({ type: 'beat', beat, lane: metronomeLane(s, beat) });
    if (
      s.beat < METRONOME_BEATS &&
      tick > metronomeBeatTick(s.beat) + METRONOME_WINDOW
    )
      decide(s, out, { type: 'miss', beat: s.beat, why: 'late' });
    if (s.beat < METRONOME_BEATS) return;
    s.endedAt = tick;
    out.push({ type: 'end', hits: s.hits, misses: s.misses });
  },
  time: (s) => (s.endedAt ?? s.tick) / HZ,
  summary: (s, events) => ({
    hits: s.hits,
    misses: s.misses,
    strays: s.strays,
    end: s.endedAt ?? -1,
    beats: events.filter(([, ev]) => ev.type === 'beat').length,
  }),
};

/** Taps every beat's lane on the beat's own tick: a perfect run. */
export const metronomeBot: SimBot<MetronomeState, MetronomeLane> = (s, tick) =>
  s.beat < METRONOME_BEATS && tick + 1 === metronomeBeatTick(s.beat)
    ? [metronomeLane(s, s.beat)]
    : [];

/**
 * A perfect run's taps as a player gives them: each beat's lane at the
 * beat's time in sim seconds. A host test presses them at those times at any
 * frame rate and must reach the state metronomeBot's run reaches.
 */
export function metronomeTaps(
  o: MetronomeOptions,
): readonly (readonly [atS: number, lane: MetronomeLane])[] {
  return Array.from({ length: METRONOME_BEATS }, (_, beat) => [
    metronomeBeatTick(beat) / HZ,
    metronomeLane(o, beat),
  ]);
}
