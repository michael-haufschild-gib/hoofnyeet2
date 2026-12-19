/**
 * The cue planner (design §3.6): what a sim event or a named cue sounds
 * like, worked out as plain data for the applier to play. Pure: the same
 * rule, event, state, placing and stream give the same plan, so a replay
 * plans the same sounds.
 */

import { type DeepReadonly, nextRandom, type Stream } from '@kiln/core';

/** The mixer's buses. Each has its own mute and voice cap; only 'music' ducks. */
export type Bus = 'music' | 'sfx' | 'ui';

/** How far a voice dips the music bus as it starts: 'hit' a little, 'big' deep. */
export type Duck = 'hit' | 'big';

/** A cue's rank on a full bus: a voice may steal only one of lower priority. */
export type Priority = 0 | 1 | 2 | 3;

/**
 * One voice to play, in context time and buffer seconds. The applier holds
 * it by key: a plan whose key it holds already does nothing, and cancel()
 * and ahead() stop voices by key before they start.
 */
export interface VoicePlan<Sound extends string = string> {
  readonly sound: Sound;
  /** The cue it comes from (an event type or a named cue): max and gapS count voices of one cue. */
  readonly cue: string;
  readonly key: string;
  /**
   * The target start in context time. A late one-shot plays from offsetS,
   * a late loop seeks to its beat. An effect filling the bus can wait one
   * block if it is the first priority-0 steal target or a priority-1
   * one-shot with max 1.
   */
  readonly whenS: number;
  /** Seconds into the buffer to start from. */
  readonly offsetS: number;
  readonly bus: Bus;
  /** The voice's own gain, under its bus level. */
  readonly gain: number;
  /** Its playbackRate, which shifts its pitch too. */
  readonly rate: number;
  /** Loop start and end in buffer seconds; absent for a one-shot. */
  readonly loop?: readonly [number, number];
  readonly priority: Priority;
  readonly duck?: Duck;
  /** Voices of this cue sounding at once; a new one past it steals the oldest. */
  readonly max?: number;
  /** Seconds a voice of this cue must start after another one still sounding, or it is dropped. */
  readonly gapS?: number;
}

/**
 * How a cue sounds. `sound` is one sound, a list drawn from at random, or a
 * function of the event and state (null: no sound this time). `gain` is a
 * level or a range drawn from, `rate` a range drawn from; the defaults are
 * bus 'sfx', gain 1, rate 1 and priority 1. `hapticMs` is for the host,
 * which buzzes through the platform's HapticsPort; plans leave it out.
 */
export interface CueRule<S, Ev, Sound extends string = string> {
  readonly sound:
    | Sound
    | readonly Sound[]
    | ((ev: Ev, s: DeepReadonly<S>) => Sound | null);
  readonly bus?: Bus;
  readonly gain?: number | readonly [number, number];
  readonly rate?: readonly [number, number];
  readonly priority?: Priority;
  readonly max?: number;
  readonly gapMs?: number;
  readonly duck?: Duck;
  readonly hapticMs?: number | readonly number[];
}

/** A named cue due at sim time `atS`, as CueTable.ahead lists it; `key` names the thing it sounds for. */
export interface AheadCue<Named extends string = string> {
  readonly cue: Named;
  readonly atS: number;
  readonly key: string;
}

/**
 * A game's sounds: a rule per event type, named cues, and `ahead`, the
 * named cues due between two sim times (chart arrivals), queried every tick
 * over the next CUE_LOOKAHEAD_S so they can start on time.
 */
export interface CueTable<
  S,
  E extends { readonly type: string },
  Sound extends string = string,
  Named extends string = string,
> {
  readonly on: {
    readonly [T in E['type']]?: CueRule<S, Extract<E, { type: T }>, Sound>;
  };
  readonly named: Readonly<Record<Named, CueRule<S, void, Sound>>>;
  ahead?(
    s: DeepReadonly<S>,
    fromS: number,
    toS: number,
  ): readonly AheadCue<Named>[];
}

/** Seconds of sim time CueTable.ahead looks ahead each tick. */
export const CUE_LOOKAHEAD_S = 0.1;

/** Where a cue plays: its cue name, its key and the context time to start at (AudioClock.device of its sim time). */
export interface CuePlace {
  readonly cue: string;
  readonly key: string;
  readonly whenS: number;
}

/** A level, or a draw from a range. */
function level(value: number | readonly [number, number], rng: Stream): number {
  if (typeof value === 'number') return value;
  return value[0] + (value[1] - value[0]) * nextRandom(rng);
}

/** The rule's sound for this event: drawn from a list, or asked of its function. */
function soundOf<S, Ev, Sound extends string>(
  sound: CueRule<S, Ev, Sound>['sound'],
  ev: Ev,
  s: DeepReadonly<S>,
  rng: Stream,
): Sound | null {
  if (typeof sound === 'function') return sound(ev, s);
  if (typeof sound === 'string') return sound;
  const picked = sound[Math.floor(nextRandom(rng) * sound.length)];
  if (picked === undefined)
    throw new RangeError(
      '[AGENT FIX]: a CueRule lists no sounds; give it at least one, or a function that returns null when it should stay silent.',
    );
  return picked;
}

/**
 * The voice `rule` plays for `ev` in state `s` at `at`, or null when its
 * sound function gives none. Draws from `rng` in a fixed order: the sound
 * (from a list), then the gain (from a range), then the rate.
 */
export function planCue<S, Ev, Sound extends string>(
  rule: CueRule<S, Ev, Sound>,
  ev: Ev,
  s: DeepReadonly<S>,
  at: CuePlace,
  rng: Stream,
): VoicePlan<Sound> | null {
  const sound = soundOf(rule.sound, ev, s, rng);
  if (sound === null) return null;
  return {
    sound,
    cue: at.cue,
    key: at.key,
    whenS: at.whenS,
    offsetS: 0,
    bus: rule.bus ?? 'sfx',
    gain: level(rule.gain ?? 1, rng),
    rate: level(rule.rate ?? 1, rng),
    priority: rule.priority ?? 1,
    duck: rule.duck,
    max: rule.max,
    gapS: rule.gapMs === undefined ? undefined : rule.gapMs / 1000,
  };
}
