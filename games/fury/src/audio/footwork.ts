import { FOOTWORK } from '../sim/footwork';
import { STEP } from '../sim/tuning';
import { commandShow } from '../sim/types/command';
import type { FootCode } from '../sim/types/footwork';
import type { Side } from '../sim/types/types';
import type { FuryAudio } from './audio';
import type { AudioId } from './ids';
import { FOOTWORK_FOLEY } from './foley';
import type { FurySfx } from './sfx';

/** The drill follows the printed order even if the foley table changes order. */
export function billSounds(earned: number) {
  return [
    ...new Set(
      FOOTWORK.slice(0, earned).flatMap(({ code }) =>
        FOOTWORK_FOLEY[code].map((note) => note.sound),
      ),
    ),
  ];
}

/** All the one-shots used by the live command scores. */
export const FOOTWORK_SOUNDS: readonly AudioId[] = billSounds(FOOTWORK.length);

// Brass and long voices sit under the percussive attacks. Save space for the standard kick and kill cues.
const TRIM: Partial<Record<FurySfx, number>> = {
  jump: 0.63,
  sheep: 0.67,
  'tooth-plink': 0.67,
  squish: 0.61,
  barbershop: 0.73,
  metalcrash: 0.77,
  water: 0.81,
  'fury-clincher': 1.1,
  'court-clobber': 1.1,
};

const LEVEL = [0, 0.39, 0.61, 0.74] as const;

function note(
  sound: FurySfx,
  rate: number,
  tick: number,
  lane: number,
  priority: 1 | 2 | 3,
) {
  return {
    sound,
    delay: tick * STEP,
    gain: LEVEL[priority] * (TRIM[sound] ?? 1),
    rate: rate * (1 + 0.019 * lane),
    priority,
  };
}

/** Stage each strike on its command tick. The caller can release this take without touching another. */
export function startFootworkSound(
  audio: FuryAudio,
  code: FootCode,
  side: Side,
) {
  const { strikes } = commandShow(code);
  let index = 0;
  const notes = [];
  for (const { sound, rate, tick } of FOOTWORK_FOLEY[code]) {
    if (tick !== undefined) {
      notes.push(note(sound, rate, tick, side, 1));
      continue;
    }
    const strike = strikes[index++];
    if (!strike) continue;
    notes.push(
      note(
        sound,
        rate,
        strike.tick,
        -side * strike.side,
        index === strikes.length ? 3 : 2,
      ),
    );
  }
  return audio.playEffects(notes);
}
