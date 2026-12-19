import type { CueRule, Priority } from '../../../../packages/audio/src/index';
import type { FuryState } from '../sim/types/types';
import type { FURY_SOUNDS } from './ids';

/** One effect the brawl can play. */
export type FurySfx = (typeof FURY_SOUNDS)[number];

/** A playback rate, or the range a cue draws one from. */
type Rate = number | readonly [number, number];

/** What a named cue may add to its sound, level, pitch and rank. */
export type EffectMix = Pick<
  CueRule<FuryState, void, FurySfx>,
  'duck' | 'hapticMs' | 'gapMs' | 'max'
>;

/** A named cue: `sound` at `gain` on the effects bus, its pitch `rate` (or a range drawn from), ranked `priority`. */
export function sfx<Ev = void>(
  sound: FurySfx,
  gain: number,
  rate: Rate = 1,
  priority: Priority = 1,
  extra: EffectMix = {},
): CueRule<FuryState, Ev, FurySfx> {
  const range = typeof rate === 'number' ? ([rate, rate] as const) : rate;
  return { sound, gain, rate: range, priority, ...extra };
}

/** A field prize gives way to the podium if earned on the finishing blow. */
export function fieldReward<Ev>(
  sound: FurySfx,
  gain: number,
  rate: number,
  priority: Priority,
  extra: EffectMix,
): CueRule<FuryState, Ev, FurySfx> {
  return {
    ...sfx<Ev>(sound, gain, rate, priority, extra),
    sound: (_, s) => (s.phase === 'clear' ? null : sound),
  };
}
