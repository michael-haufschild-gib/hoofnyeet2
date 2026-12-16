import { random } from '../../game/content';
import { shuffled } from './mutators';

/**
 * Ways of seeing a level. They change nothing about the fight: the whole
 * picture is put through a different shader, one vision at a time.
 */
export const VISIONS = [
  {
    id: 'noir',
    name: 'FILM NOIR',
    blurb: 'ONLY THE BLOOD IS IN COLOUR',
    bright: false,
  },
  {
    id: 'acid',
    name: 'BAD HAY',
    blurb: 'THE COLOURS HAVE OPINIONS NOW',
    bright: true,
  },
  {
    id: 'drunk',
    name: 'ONE FOR THE ROAD',
    blurb: 'THE CAMERA HAS BEEN DRINKING',
    bright: true,
  },
  {
    id: 'vhs',
    name: 'RENTAL COPY',
    blurb: 'BE KIND. REWIND. KILL.',
    bright: true,
  },
  {
    id: 'budget',
    name: 'BUDGET CUTS',
    blurb: 'THE GRAPHICS DEPARTMENT WAS YEETED',
    bright: false,
  },
  {
    id: 'thermal',
    name: 'HEAT VISION',
    blurb: 'EVERYONE LOOKS DELICIOUS',
    bright: false,
  },
  {
    id: 'rain',
    name: 'THE GIBLETRIX',
    blurb: 'THERE IS NO SPOON. ONLY SPLEEN.',
    bright: false,
  },
] as const;

/** Key of one vision. */
export type VisionId = (typeof VISIONS)[number]['id'];

/** Route stop of the first vision. Before it the worlds are seen as painted. */
const FIRST = 3;
/** Stops in a lap of the tour: from the second lap every level has a vision. */
const LAP = 12;

/** The vision every run meets first; the others follow in a shuffled order. */
const OPENER: VisionId = 'rain';

function visionOrder(seed: number): VisionId[] {
  const rest = VISIONS.map((entry) => entry.id).filter((id) => id !== OPENER);
  return [OPENER, ...shuffled(rest, random(seed * 17 + 5))];
}

/**
 * The vision a route stop is seen through, if any: every other level at
 * first. With the lights out (`dark`) only the ones that stay bright turn up.
 */
export function visionAt(seed: number, stop: number, dark: boolean) {
  if (stop < FIRST) return null;
  if (stop < LAP && (stop - FIRST) % 2 === 1) return null;
  const turn = stop < LAP ? (stop - FIRST) / 2 : stop - LAP + 5;
  const order = visionOrder(seed).filter(
    (id) => !dark || VISIONS.some((entry) => entry.id === id && entry.bright),
  );
  return order[turn % order.length] ?? null;
}

/** The number the colour grade knows a vision by: 0 for none. */
export function visionNumber(id: VisionId | null) {
  return id ? VISIONS.findIndex((entry) => entry.id === id) + 1 : 0;
}

/** The catalogue entry behind a vision id. */
export function visionDef(id: VisionId) {
  return VISIONS.find((entry) => entry.id === id) ?? VISIONS[0];
}
