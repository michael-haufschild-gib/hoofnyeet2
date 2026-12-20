import {
  DEMOLITION_DISPLAY,
  DEMOLITION_GO,
  type demolitionResult,
} from '../sim/demolition';
import { STEP } from '../sim/tuning';
import type { FuryCue } from './cues';
import type { FuryCues } from './player';

const SECOND = Math.round(1 / STEP);
const SALVO = DEMOLITION_DISPLAY - SECOND;
type Result = ReturnType<typeof demolitionResult>;

const SCORE: Record<Result, Partial<Record<number, FuryCue>>> = {
  playing: {
    0: 'boss-roll',
    [DEMOLITION_GO - 3 * SECOND]: 'hoof-three',
    [DEMOLITION_GO - 2 * SECOND]: 'hoof-two',
    [DEMOLITION_GO - SECOND]: 'hoof-one',
    [DEMOLITION_GO]: 'last-bell',
  },
  wrecked: {
    0: 'boss-boom',
    24: 'boss-cheer',
    102: 'loot-coin',
    236: 'riverdance-applause',
    [SALVO]: 'boss-pop',
  },
  timeout: {
    0: 'last-bell',
    72: 'scold-laugh',
    240: 'pony-snort',
  },
};

/** The workshop's opening and result sounds share the simulation ticks used for its poses. */
export function soundDemolition(
  cues: Pick<FuryCues, 'play'>,
  elapsed: number,
  age: number,
  result: Result,
) {
  const cue = SCORE[result][result === 'playing' ? elapsed : age];
  if (cue) cues.play(cue);
  if (result === 'playing') return;
  if (age === 215) cues.play('judges');
  // Office opens quietly for half a second. The sting and wind must
  // each reach the first audible downbeat when the other bus is muted.
  if (age === SALVO) cues.play(result === 'wrecked' ? 'clear' : 'scrap-wah');
  if (age === DEMOLITION_DISPLAY - SECOND / 2) cues.play('travel');
}
