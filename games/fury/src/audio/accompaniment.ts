import type { MusicMeta } from '../../../../packages/audio/src/index';
import type { DeepReadonly } from '../../../../packages/core/src/index';
import { TRACKS, type TrackId } from '../sim/chart/music';
import { SWEEP_TIME } from '../sim/combat/supers';
import { STEP } from '../sim/tuning';
import type { FuryState } from '../sim/types/types';
import type { FurySfx } from './sfx';

type Loop = Exclude<TrackId, 'main'>;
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

interface Note {
  instrument: MusicMeta<FurySfx>;
  rate: number;
  gain: number;
}

// The rib, floor tom and tooth ring at 295, 92 and 1496 Hz respectively.
// Transpose the whole section with the recorded loop on later circuits.
function voice(stroke: Stroke, [root, third]: Chord, rate: number): Note {
  const pitch = 293.665 * rate * 2 ** (root / 12);
  switch (stroke) {
    case 'drum':
      return { instrument: TOM, gain: 0.78, rate: pitch / (2 * 92) };
    case 'tap':
      return { instrument: TOM, gain: 0.48, rate: pitch / (3 * 92) };
    case 'gallop':
      return { instrument: BLOCK, gain: 1, rate };
    case 'clap':
      return { instrument: CLAP, gain: 0.7, rate };
    case 'tooth':
      return { instrument: TOOTH, gain: 0.24, rate: (pitch * 4) / 1496 };
    default: {
      const interval = stroke === 3 ? third : INTERVALS[stroke];
      return {
        instrument: RIB,
        gain: 0.51,
        rate: (pitch * 2 ** (interval / 12)) / 295,
      };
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
