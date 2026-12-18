/**
 * The metronome's game pieces around its sim, each in the shape design
 * section 3.2 gives a GameDef member: the catalog and its load groups, the
 * action map, the cue table, the save schema and its settling, the screen
 * flow, the UI snapshot and its commands, calm, resume and the outcome of
 * its events. The scene is the host test's to give (MetronomeProbe), as is
 * the clock when it wants the audio one.
 */

import { defineCatalog } from '../../../assets/src/index.ts';
import type { AheadCue, CueTable } from '../../../audio/src/index.ts';
import {
  type DeepReadonly,
  type Json,
  machine,
  type SaveSchema,
} from '../../../core/src/index.ts';
import type { ActionMap } from '../../../platform/src/index.ts';
import {
  METRONOME_BEATS,
  metronomeBeatTick,
  type MetronomeEvent,
  type MetronomeLane,
  metronomeSim,
  type MetronomeState,
} from './sim.ts';

const NO_PICTURES = { gpu: 0, imageCopies: 0 } as const;
const NO_SOUNDS = { audio: 0, encodedAudio: 0 } as const;

/**
 * Two files public/ ships, as tooling/assets/catalog.mjs measures them: the
 * coin clip the cues play (group 'shell') and a sprite sheet for the level
 * (group 'level').
 */
const catalog = defineCatalog({
  images: {
    faces: { url: '/arcade/faces.webp', bytes: 70_510, w: 576, h: 384 },
  },
  sounds: {
    coin: {
      url: '/audio/coin.mp3',
      bytes: 5477,
      samples: 13_230,
      rate: 22_050,
      channels: 1,
      delaySamples: 1105,
      paddingSamples: 65,
    },
  },
  fonts: {},
  groups: { shell: ['coin'], level: ['faces'] },
  sizes: {
    shell: {
      ...NO_PICTURES,
      audio: 4 * (1105 + 13_230 + 65),
      encodedAudio: 5477,
    },
    level: { gpu: 4 * 576 * 384, imageCopies: 70_510, ...NO_SOUNDS },
  },
});

/** A load group of the metronome's catalog. */
export type MetronomeGroup = keyof typeof catalog.groups;

const LANES: readonly MetronomeLane[] = ['L', 'R'];

/** F and J (or the arrows, or the pad's bottom and right buttons) tap a lane; Escape and P pause; each half of the screen is a lane's zone. */
const input: ActionMap<MetronomeLane> = {
  keys: { KeyF: 'L', KeyJ: 'R', ArrowLeft: 'L', ArrowRight: 'R' },
  pause: ['Escape', 'KeyP'],
  pad: { 0: 'L', 1: 'R' },
  zones: LANES.map((action, index) => ({
    action,
    rect: (v) => [(index * v.width) / 2, 0, v.width / 2, v.height],
  })),
};

/**
 * A hit plays the coin clip; the named cue 'tick' plays it quietly on the
 * ui bus for every beat, planned ahead so it starts on the beat.
 */
const cues: CueTable<MetronomeState, MetronomeEvent, 'coin', 'tick'> = {
  on: {
    hit: { sound: 'coin', gain: [0.8, 1], rate: [0.95, 1.05], priority: 2 },
  },
  named: { tick: { sound: 'coin', bus: 'ui', gain: 0.3 } },
  ahead(s, fromS, toS) {
    const due: AheadCue<'tick'>[] = [];
    for (let beat = 0; beat < METRONOME_BEATS; beat += 1) {
      const atS = metronomeBeatTick(beat) / metronomeSim.hz;
      if (atS > fromS && atS <= toS)
        due.push({ cue: 'tick', atS, key: `tick:${s.level}:${beat}` });
    }
    return due;
  },
};

/** The metronome's save: the best hit count and the levels played. */
export interface MetronomeSave {
  readonly best: number;
  readonly plays: number;
}

/** A property of untrusted data, or undefined. */
function field(raw: unknown, key: string): unknown {
  return typeof raw === 'object' && raw !== null
    ? Reflect.get(raw, key)
    : undefined;
}

/** A count from untrusted data: a whole number from 0, else 0. */
function count(raw: unknown): number {
  return typeof raw === 'number' && Number.isSafeInteger(raw) && raw >= 0
    ? raw
    : 0;
}

/**
 * Version 2 under 'kiln:metronome:save'. Version 1 kept the best alone; an
 * older build kept it as bare digits under 'metronome-best'.
 */
const save: SaveSchema<MetronomeSave> = {
  key: 'kiln:metronome:save',
  version: 2,
  fresh: () => ({ best: 0, plays: 0 }),
  parse: (raw) => ({
    best: count(field(raw, 'best')),
    plays: count(field(raw, 'plays')),
  }),
  migrate: { 1: (prev) => ({ best: field(prev, 'best'), plays: 0 }) },
  legacy: [{ key: 'metronome-best', toV1: (raw) => ({ best: Number(raw) }) }],
};

/** Banks a run: the best hits so far, and one more play for a level ended or lost. */
function settle(
  saved: MetronomeSave,
  s: DeepReadonly<MetronomeState>,
  why: 'level' | 'death' | 'quit' | 'hidden',
): MetronomeSave {
  return {
    best: Math.max(saved.best, s.hits),
    plays: saved.plays + (why === 'level' || why === 'death' ? 1 : 0),
  };
}

/** The metronome's screens. */
export type MetronomeScreen = 'title' | 'play' | 'result';

/** What moves the screens: start from the title, the level's end, Again (the same level) and quit. */
export type MetronomeFlowEvent = {
  readonly type: 'start' | 'end' | 'again' | 'quit';
};

const flow = machine<MetronomeScreen, MetronomeFlowEvent>('title', {
  title: { start: 'play' },
  play: { end: 'result', quit: 'title' },
  result: { again: 'play', quit: 'title' },
});

/** What the screens show: hits, misses and the beats still to come. */
export interface MetronomeUi {
  readonly hits: number;
  readonly misses: number;
  readonly left: number;
}

/** The UI snapshot of `s`; `prev` itself while nothing it shows changed, so React skips the render. */
function ui(
  s: DeepReadonly<MetronomeState>,
  prev: MetronomeUi | null,
): MetronomeUi {
  const left = METRONOME_BEATS - s.beat;
  if (
    prev !== null &&
    prev.hits === s.hits &&
    prev.misses === s.misses &&
    prev.left === left
  )
    return prev;
  return { hits: s.hits, misses: s.misses, left };
}

/** An on-screen button the UI sends: a tap on a lane. */
export interface MetronomeCommand {
  readonly type: 'tap';
  readonly lane: MetronomeLane;
}

/** The action a command becomes: its lane while the level runs, nothing after. */
function command(
  c: MetronomeCommand,
  s: DeepReadonly<MetronomeState>,
): MetronomeLane | null {
  return s.endedAt === null ? c.lane : null;
}

/** Calm (the governor may raise quality) once the level ended, or with the next beat over 0.25 s away. */
function calm(s: DeepReadonly<MetronomeState>): boolean {
  if (s.endedAt !== null) return true;
  return metronomeBeatTick(s.beat) - s.tick > 0.25 * metronomeSim.hz;
}

/** What a resume token keeps: the run's options while its level runs, so a reload offers the same level. */
function resume(s: DeepReadonly<MetronomeState>): Json | null {
  return s.endedAt === null ? { seed: s.seed, level: s.level } : null;
}

/** The level's end is the run's: a metronome run plays one level, so 'end' is its final outcome. */
function outcome(ev: MetronomeEvent): 'final' | null {
  return ev.type === 'end' ? 'final' : null;
}

/** Every group a run loads, whatever its options: the shell's, then the level's. */
function groups(): MetronomeGroup[] {
  return ['shell', 'level'];
}

/**
 * The metronome as a host runs it: every member of @kiln/host's GameDef but
 * the scene, so `{ ...metronome, scene }` is a GameDef. It runs on the
 * performance clock, so it plays before audio unlocks; give
 * `clock: 'audio'` to run it on the audio clock.
 */
export const metronome = {
  id: metronomeSim.id,
  sim: metronomeSim,
  catalog,
  groups,
  input,
  cues,
  save,
  clock: 'performance',
  flow,
  ui,
  command,
  settle,
  calm,
  resume,
  outcome,
} as const;
