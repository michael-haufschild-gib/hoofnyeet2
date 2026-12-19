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

type FieldSound<Ev> = Exclude<
  CueRule<FuryState, Ev, FurySfx>['sound'],
  readonly FurySfx[]
>;

/** A named cue: `sound` at `gain` on the effects bus, its pitch `rate` (or a range drawn from), ranked `priority`. */
export function sfx<Ev = void>(
  sound: FieldSound<Ev>,
  gain: number,
  rate: Rate = 1,
  priority: Priority = 1,
  extra: EffectMix = {},
): CueRule<FuryState, Ev, FurySfx> {
  const range = typeof rate === 'number' ? ([rate, rate] as const) : rate;
  return { sound, gain, rate: range, priority, ...extra };
}

/** Host event cues run after the stage has silenced the fight on the winning tick. */
export function fieldSound<Ev>(
  sound: FieldSound<Ev>,
  gain: number,
  rate: Rate,
  priority: Priority,
  extra: EffectMix = {},
): CueRule<FuryState, Ev, FurySfx> {
  return sfx<Ev>(
    (ev, s) => {
      if (s.phase === 'clear') return null;
      return typeof sound === 'string' ? sound : sound(ev, s);
    },
    gain,
    rate,
    priority,
    extra,
  );
}
