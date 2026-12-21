import { CUE_LOOKAHEAD_S } from '../../../../packages/audio/src/index';
import { FOOTWORK } from '../sim/footwork';
import { STEP } from '../sim/tuning';
import { commandShow, type CommandShow } from '../sim/types/command';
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

type Spot = (typeof FOOTWORK_FOLEY)[FootCode][number];
type Voice = ReturnType<typeof note>;
type Release = ReturnType<FuryAudio['playEffects']>;

interface Part {
  readonly voice: Voice;
  readonly strike: number;
  readonly contact: number;
  readonly on: Spot['on'];
  from: number;
  survived?: true;
  release?: Release;
}

function book(
  audio: FuryAudio,
  part: Part,
  elapsed: number,
  sound = part.voice.sound,
) {
  part.from = elapsed;
  const delay = part.voice.delay - elapsed;
  part.release = audio.playEffects([{ ...part.voice, sound, delay }]);
}

// The host counts future voices against the same cap as audible ones.
// Reserve prop sounds over its normal horizon, even during a long chain.
function advance(audio: FuryAudio, parts: Part[], elapsed: number) {
  for (const part of parts) {
    if (part.voice.delay < elapsed) continue;
    if (part.release) part.release.resume(elapsed - part.from);
    // A later kill on the same tick gets first claim on the wet attack.
    else if (part.survived) book(audio, part, elapsed, 'court-clobber');
    else if (!part.on && part.voice.delay <= elapsed + CUE_LOOKAHEAD_S)
      book(audio, part, elapsed);
  }
}

// The first actor can survive a blow that kills the second. Award each
// sound to the first qualifying actor and leave the rest of the crowd quiet.
function impact(
  audio: FuryAudio,
  parts: Part[],
  strike: number,
  killed: boolean,
) {
  for (const part of parts) {
    if (part.release || part.strike !== strike || !part.on) continue;
    if (killed || part.on === 'hit') book(audio, part, part.contact);
    else if (part.contact === part.voice.delay) part.survived = true;
  }
}

function conduct(audio: FuryAudio, opening: Voice[], parts: Part[]) {
  const launch = audio.playEffects(opening);
  if (!audio.effectsEnabled.get()) parts.length = 0;

  const stop = () => {
    launch();
    for (const part of parts) part.release?.();
    parts.length = 0;
  };
  stop.hit = (strike: number, killed: boolean) =>
    impact(audio, parts, strike, killed);
  stop.resume = (elapsed: number) => {
    launch.resume(elapsed);
    advance(audio, parts, elapsed);
  };
  return stop;
}

function score(spot: Spot, side: Side, show: CommandShow, index: number) {
  const { sound, rate, tick } = spot;
  if (tick !== undefined) return note(sound, rate, tick, side, 1);
  const strike = show.strikes[index];
  if (!strike) return;
  const priority = index + 1 === show.strikes.length ? 3 : 2;
  return note(sound, rate, strike.tick, -side * strike.side, priority);
}

/** Practice has a target for every strike. Only live contact can trigger the corresponding injury. */
export function startFootworkSound(
  audio: FuryAudio,
  code: FootCode,
  side: Side,
  stage: 'practice' | 'live' = 'practice',
) {
  const show = commandShow(code);
  let index = -1;
  const opening: Voice[] = [];
  const parts: Part[] = [];
  for (const spot of FOOTWORK_FOLEY[code]) {
    if (spot.tick === undefined) index++;
    const voice = score(spot, side, show, index);
    if (!voice) continue;
    if (stage === 'practice' || (!spot.on && voice.delay === 0)) {
      opening.push(voice);
      continue;
    }
    parts.push({
      voice,
      strike: index,
      contact: (show.strikes[index]?.tick ?? 0) * STEP,
      on: spot.on,
      from: 0,
    });
  }
  return conduct(audio, opening, parts);
}
