import type { MusicMeta } from '../../../../packages/audio/src/index';
import type { DeepReadonly } from '../../../../packages/core/src/index';
import { KNOCKOUT_CUES } from '../content/finish';
import {
  bossTrack,
  lapRate,
  TITLE_TRACK,
  TRACKS,
  type TrackId,
} from '../sim/chart/music';
import { SWEEP_TIME } from '../sim/combat/supers';
import { KNOCKOUT_TIME, STEP } from '../sim/tuning';
import type { FuryState, Rank } from '../sim/types/types';
import type { FurySfx } from './sfx';

type Loop = Exclude<TrackId, typeof TITLE_TRACK>;
type Fight = DeepReadonly<FuryState>;
type Stroke = 'drum' | 'tap' | 'clap' | 'gallop' | 'tooth' | 1 | 3 | 5 | 8;
type Bar = readonly (Stroke | null)[];
type Chord = readonly [root: number, third: 3 | 4];

interface Part {
  chords: readonly Chord[];
  backbeat: Bar;
}

// Root in semitones from the D4 rib. Candy shifts its entire riff up a
// half step every other bar, and the calliope is in three.
const D: Chord = [0, 4];
const G: Chord = [5, 4];
const Eb: Chord = [1, 4];
const Dm: Chord = [0, 3];
const Em: Chord = [2, 3];
const T = 'drum';
const H = 'gallop';
const C = 'clap';
const rest = null;
const PARTS: Readonly<Record<Loop, Part>> = {
  farm: {
    chords: [G, G, D, D],
    backbeat: [T, rest, C, rest, 5, rest, H, rest],
  },
  candy: { chords: [D, Eb], backbeat: [rest, 1, C, rest, rest, 3, C, rest] },
  carnival: { chords: [Dm, [-5, 4]], backbeat: [T, rest, 3, rest, C, rest] },
  office: { chords: [D], backbeat: [rest, H, rest, 5, rest, 1, rest, C] },
  moon: {
    chords: [[-5, 3], [3, 4], [-2, 4], Em],
    backbeat: [1, rest, C, 8, rest, 5, C, rest],
  },
  afterlife: {
    chords: [[-1, 4], [-1, 4], Eb, Eb],
    backbeat: [T, rest, rest, 5, rest, H, rest, rest],
  },
  'boss-act1': {
    chords: [Em],
    backbeat: [T, rest, rest, rest, 5, rest, H, rest],
  },
  'boss-act2': {
    chords: [Dm],
    backbeat: [T, rest, rest, C, rest, 5, rest, rest],
  },
  'boss-act3': {
    chords: [[4, 3]],
    backbeat: [T, rest, rest, 5, rest, rest, 1, rest],
  },
};

// Two bars of Buttercup's rising three notes followed by the plunge.
// The fight's last bar climbs again, finishing on a literal loose tooth.
const CHARGE: Bar = [T, 1, C, 3, 5, rest, H, rest, 8, 5, C, 3, 1, rest, T, C];
const WALTZ: Bar = [T, 1, 3, rest, 5, C, 8, rest, 5, 3, 1, rest];
const BRAWL: Bar = [T, rest, C, 1, T, rest, 5, rest];
const FINISH: Bar = [T, 1, C, 3, 5, T, rest, 'tooth'];
const PULSE: Bar = [T, 'tap', rest, rest];
// A low pickup, then a hole for the hoof on the booked lunge beat.
const TELL: Bar = [rest, 'tap'];

function hit(bar: Bar, eighth: number) {
  return bar[eighth % bar.length] ?? null;
}

function recent(s: Fight, beats: number) {
  const last = s.pony.connectedTick;
  if (last === undefined) return false;
  const landed = last * STEP;
  return landed >= s.since && s.time - landed < beats * s.grid.beat;
}

/** One offbeat answer to each landed trick note, high and brittle on the fourth and up. */
function answer(s: Fight, eighth: number): Stroke | null {
  if (eighth % 2 === 0 || !recent(s, 1)) return null;
  const side = s.tape.at(-1);
  if (side === undefined) return null;
  if (s.tape.length >= 4) return side === -1 ? 'tooth' : 8;
  return side === -1 ? 1 : 5;
}

function bossBar(s: Fight, part: Part, at: number) {
  let health = 0;
  let full = 0;
  for (const enemy of s.enemies) {
    if (enemy.kind !== 'boss') continue;
    if (enemy.path.type === 'lunge' && enemy.at - at < s.grid.beat - STEP)
      return TELL;
    health += enemy.hp;
    full += enemy.maxHp;
  }
  if (health <= 0) return null;
  const alone = s.tally.bosses > s.checkpoint.tally.bosses;
  if (health * 3 <= full) return FINISH;
  return alone || 3 * health <= full * 2 ? BRAWL : part.backbeat;
}

function wave(s: Fight, part: Part, eighth: number, at: number) {
  if (s.meter.until > at) {
    const rush = part.backbeat.length === 6 ? WALTZ : CHARGE;
    return hit(rush, eighth);
  }
  const reply = answer(s, eighth);
  if (reply) return reply;
  const building = s.tally.combo >= 5 || s.meter.rage >= 0.6;
  if (s.wave === 0 && !building) return null;
  const note = hit(part.backbeat, eighth);
  if (!note && s.tape.length >= 3 && eighth % 4 === 3 && recent(s, 3)) return 3;
  return note;
}

function play(s: Fight, part: Part, eighth: number, at: number) {
  if (s.meter.detonationTick !== undefined || s.meter.special) return null;
  if (at < s.meter.sweep.until - SWEEP_TIME + s.grid.beat) return null;
  if (s.pony.hearts === 1 && s.pony.maxHearts > 1 && s.meter.until <= at)
    return hit(PULSE, eighth);
  if (s.phase === 'wave') return wave(s, part, eighth, at);
  const bar = bossBar(s, part, at);
  if (!bar) return null;
  return hit(bar, eighth) ?? answer(s, eighth);
}

// Gapless lengths and LAME padding from tooling/assets/mp3.mjs. A decoder
// that leaves encoder delay on a half-speed note can push it 52 ms late.
const MP3 = { rate: 22_050, delaySamples: 1105 };
const RIB = {
  ...MP3,
  sound: 'marrow',
  samples: 13_230,
  paddingSamples: 65,
} as const;
const TOM = {
  ...MP3,
  sound: 'frog-tom',
  samples: 12_348,
  paddingSamples: 371,
} as const;
const BLOCK = {
  ...MP3,
  sound: 'clack-block',
  samples: 10_584,
  paddingSamples: 407,
} as const;
const CLAP = {
  ...MP3,
  sound: 'peanut-gallery',
  samples: 11_466,
  paddingSamples: 101,
} as const;
const TOOTH = {
  ...MP3,
  sound: 'tooth-plink',
  rate: 44_100,
  samples: 26_460,
  paddingSamples: 83,
} as const;

/** One pitched stroke of the combat or victory score. */
export interface FuryNote {
  instrument: MusicMeta<FurySfx>;
  rate: number;
  gain: number;
}

// The rib, floor tom and tooth ring at 295, 92 and 1496 Hz respectively.
// Transpose the whole section with the recorded loop on later circuits.
const D4 = 293.665;

function rootHz([root]: Chord, rate: number) {
  return D4 * rate * 2 ** (root / 12);
}

function rib(hz: number, gain: number): FuryNote {
  return { instrument: RIB, rate: hz / 295, gain };
}

function tom(hz: number, gain: number): FuryNote {
  return { instrument: TOM, rate: hz / 92, gain };
}

function tooth(hz: number, gain: number): FuryNote {
  return { instrument: TOOTH, rate: hz / 1496, gain };
}

function voice(stroke: Stroke, chord: Chord, rate: number): FuryNote {
  const pitch = rootHz(chord, rate);
  switch (stroke) {
    case 'drum':
      return tom(pitch / 2, 0.78);
    case 'tap':
      return tom(pitch / 3, 0.48);
    case 'gallop':
      return { instrument: BLOCK, gain: 1, rate };
    case 'clap':
      return { instrument: CLAP, gain: 0.7, rate };
    case 'tooth':
      return tooth(pitch * 4, 0.24);
    default: {
      const interval = stroke === 3 ? chord[1] : INTERVALS[stroke];
      return rib(pitch * 2 ** (interval / 12), 0.51);
    }
  }
}

const INTERVALS = { 1: 0, 5: 7, 8: 12 };

/** One seat on the music bus, written in eighths from the current loop's first beat. */
export function playAlong(s: Fight, track: Loop, rate: number, eighth: number) {
  if (s.phase !== 'wave' && s.phase !== 'boss') return null;
  // Keep the opening stunt and launch clear, even if the last wave earned a rampage.
  if (s.phase === 'boss' && eighth < 8) return null;
  const part = PARTS[track];
  // All combat loops are thirty seconds, hence exactly BPM eighths.
  const index = eighth % TRACKS[track];
  const at = s.grid.zero + (s.grid.beat * eighth) / 2;
  const stroke = play(s, part, index, at);
  if (!stroke) return null;
  const bar = Math.floor(index / part.backbeat.length);
  const chord = part.chords[bar % part.chords.length] ?? D;
  return voice(stroke, chord, rate);
}

// The orchestral stab was recorded in G major, also the key of the
// judges' banjo. The low answer starts in the boss's relative major.
const STAB = {
  ...MP3,
  sound: 'upgrade',
  rate: 44_100,
  samples: 176_400,
  paddingSamples: 1055,
} as const;
const G4 = 391.995;
const B4 = 493.883;
const D5 = 2 * D4;
const BURST = Math.round(KNOCKOUT_CUES.breakup / STEP);
const JUDGES = Math.round(KNOCKOUT_TIME / STEP);
const GRADE = Math.round(KNOCKOUT_CUES.rank / STEP);

type Accent = readonly [melody: FuryNote, backing?: FuryNote];
type Phrase = Readonly<Partial<Record<number, Accent>>>;

// Sixteenths at 120 bpm. Let the high bell and coin take the first
// offbeat, then climb through G as the crowd piles in.
const REVEAL: Phrase = {
  [BURST]: [tom(G4 / 4, 1), { instrument: STAB, rate: 1, gain: 1 }],
  [BURST + 30]: [{ instrument: CLAP, rate: 1, gain: 0.85 }],
  [BURST + 45]: [rib(D4, 0.84)],
  [BURST + 60]: [rib(G4, 0.89)],
  [BURST + 75]: [rib(B4, 0.93)],
  [JUDGES]: [tooth(D5, 0.54), tom(G4 / 4, 0.93)],
  [JUDGES + 15]: [rib(D5, 0.78)],
  [JUDGES + 30]: [rib(B4, 0.91)],
};

// Meet the banjo at 128 bpm. The best runs get a flourish up to
// high G and a C gets a deadpan octave drop.
const BOWS: Record<Rank, Phrase> = {
  S: {
    0: [rib(G4, 1), tom(G4 / 2, 0.91)],
    14: [rib(B4, 0.98)],
    28: [rib(D5, 0.97)],
    42: [tooth(G4 * 2, 0.68)],
  },
  A: { 0: [rib(D4, 0.96)], 14: [rib(G4, 0.98)], 28: [tooth(D5, 0.57)] },
  B: { 0: [rib(D4, 0.98)], 28: [rib(G4, 0.97)] },
  C: { 0: [rib(G4, 0.96)], 28: [rib(G4 / 2, 1)] },
};

/** Two parts on the freed music bus, in sim ticks since the final blow. */
export function playOvation(s: Fight, tick: number): Accent | undefined {
  if (tick >= GRADE && s.rank) return BOWS[s.rank][tick - GRADE];
  if (tick >= BURST) return REVEAL[tick];
  if (tick % 15 !== 0) return;
  // The tom and ribs answer the outgoing loop even on its sped-up laps.
  const loop = bossTrack(s.stop);
  const chord = loop === TITLE_TRACK ? Em : (PARTS[loop].chords[0] ?? Em);
  const root = rootHz(chord, lapRate(s.stop));
  const third = root * 2 ** (chord[1] / 12);
  switch (tick) {
    case 0:
      return [
        tom(root / 3, 1),
        { instrument: STAB, rate: third / (2 * G4), gain: 0.97 },
      ];
    case 15:
      return [rib(root, 0.82)];
    case 30:
      return [rib(third, 0.92)];
    case 45:
      return [rib(root * 2 ** (7 / 12), 1)];
    default:
      return;
  }
}
