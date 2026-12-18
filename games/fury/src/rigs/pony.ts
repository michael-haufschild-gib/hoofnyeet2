/**
 * Fury's pony as a rig: the seven sprites of PonyView
 * (games/fury/src/view/pony-view.ts) on bones, with the leg hips and size
 * of games/fury/src/view/pony/pivots.ts and the hoof sole of
 * quarry:lib/game/renderer/pony-rig.ts. The setup pose is the pony
 * standing still; ponyPoseLayer adds today's live pose and PONY_MOVES are
 * the keyed moves played on tracks.
 */

import type {
  BoneDef,
  RegionAttachment,
  RigDef,
  SlotDef,
} from '../../../../packages/rig/src/index';
import { PONY_ACTS } from './pony-acts';
import { PONY_KICKS } from './pony-kicks';
import { PONY_MOVES } from './pony-moves';
import { PONY_SPECIALS } from './pony-specials';

/** The coats a run puts on the pony, as games/fury/src/content/ponies.ts lists them. */
export const PONY_COATS = [
  'buttercup',
  'bubblegum',
  'pistachio',
  'midnight',
] as const;

/** One coat: its skin's name. */
export type PonyCoat = (typeof PONY_COATS)[number];

/** The pony's other heads, six cells to a sheet in the order FuryArt draws them. */
export const PONY_FACES = [
  'wail',
  'grin',
  'shades',
  'skull',
  'spring',
  'singed',
  'smirk',
  'strain',
  'cackle',
  'spiral',
  'feral',
  'bubble',
  'wink',
  'trumpet',
  'smitten',
  'aghast',
  'roar',
  'purse',
] as const;

/** One of the other heads. */
export type PonyFace = (typeof PONY_FACES)[number];

/** The leg image's height, px; it is 23 px wide. */
const LEG_HEIGHT = 58;
const BENT_HEIGHT = 53;
/** The fraction down the leg image that pivots at the hip. */
const HIP_PIVOT = 0.1;
/** The hoof's sole, as a fraction down the straight leg image. */
const SOLE = 0.985;
/** Hip to sole, px: each leg bone's length. */
const LEG_LENGTH = LEG_HEIGHT * (SOLE - HIP_PIVOT);
/** Distance along the leg bone to the sole when the knee folds. */
export const PONY_BENT_LENGTH = BENT_HEIGHT * (SOLE - HIP_PIVOT);
/** Height of the body's centre above the hooves when standing, px. */
export const PONY_BODY_Y = -57;
/** The far legs are drawn darker, behind the torso. */
const FAR_LEG_TINT = 0xc6bca5ff;

/** The art each region shows in the buttercup coat, which is the art as drawn. */
const ART = {
  tail: 'sprites/tail',
  torso: 'sprites/torso',
  head: 'sprites/head',
  offended: 'sprites/offended-head',
  straightLeg: 'sprites/straightLeg',
  bentLeg: 'sprites/bentLeg',
} as const;

/**
 * The frame a coat paints `frame` as: the art itself for buttercup, else
 * the copy the view bakes through that coat's palette.
 */
export function coatFrame(coat: PonyCoat, frame: string): string {
  return coat === 'buttercup' ? frame : `coats/${coat}/${frame}`;
}

function region(
  frame: string,
  w: number,
  h: number,
  pivot: readonly [number, number] = [0.5, 0.5],
): RegionAttachment {
  return { type: 'region', frame, x: 0, y: 0, rotation: 0, w, h, pivot };
}

/** A leg image, stood back upright against its bone's downward axis. */
function legImage(frame: string, h: number): RegionAttachment {
  return { ...region(frame, 23, h, [0.5, HIP_PIVOT]), rotation: -Math.PI / 2 };
}

/** A leg's attachments: straight, and bent at the knee for a stride's swing. */
function legs(coat: PonyCoat): Record<string, RegionAttachment> {
  return {
    straightLeg: legImage(coatFrame(coat, ART.straightLeg), LEG_HEIGHT),
    bentLeg: legImage(coatFrame(coat, ART.bentLeg), BENT_HEIGHT),
  };
}

// The size of an open mouth, a tongue or a colossal bubble must not
// decide the size of Buttercup's skull. Measure the brass stud and
// the width of the cap instead, in each 192 px frame.
const BRIDLE: Record<PonyFace, readonly [x: number, y: number, cap: number]> = {
  wail: [82, 84, 97],
  grin: [75, 87, 101],
  shades: [73, 88, 102],
  skull: [77, 89, 99],
  spring: [64, 86, 96],
  singed: [67, 103, 95],
  smirk: [73, 84, 107],
  strain: [67, 85, 94],
  cackle: [70, 84, 101],
  spiral: [73, 86, 100],
  feral: [75, 79, 101],
  bubble: [60, 84, 79],
  wink: [74, 82, 100],
  trumpet: [68, 84, 95],
  smitten: [70, 82, 100],
  aghast: [75, 81, 102],
  roar: [72, 81, 101],
  purse: [71, 81, 97],
};

/** The stud of the resting portrait is five pixels left and just under thirteen above the joint. */
function reaction(frame: string, face: PonyFace): RegionAttachment {
  const [x, y, cap] = BRIDLE[face];
  const edge = (38 * 192) / cap;
  return { ...region(frame, edge, edge, [x / 192, y / 192]), x: -5, y: -12.75 };
}

/** The default skin holds the setup drawing. Worn coats register the drawings on the bridle. */
function coatSkin(name: PonyCoat | 'default') {
  const coat = name === 'default' ? 'buttercup' : name;
  const offended = coatFrame(coat, ART.offended);
  const faces = PONY_FACES.map((face) => [
    `face:${face}`,
    name === 'default'
      ? region(coatFrame(coat, `faces/${face}`), 86, 87)
      : reaction(coatFrame(coat, `faces/${face}`), face),
  ]);
  return {
    tail: { tail: region(coatFrame(coat, ART.tail), 43, 65) },
    backLeg1: legs(coat),
    frontLeg1: legs(coat),
    torso: { torso: region(coatFrame(coat, ART.torso), 108, 75) },
    backLeg2: legs(coat),
    frontLeg2: legs(coat),
    head: {
      head: region(coatFrame(coat, ART.head), 71, 87),
      'offended-head':
        name === 'default'
          ? region(offended, 71, 66)
          : {
              ...region(offended, 67, 62, [112 / 320, 127 / 296]),
              x: -5,
              y: -12.75,
            },
      ...Object.fromEntries(faces),
    },
  };
}

/** A bone hung from 'body' at (x, y) in its axes, square to it. */
function part(name: string, x: number, y: number): BoneDef {
  return { name, parent: 'body', x, y, rotation: 0, length: 0 };
}

/** A leg bone from its hip at (x, 5) in body axes, its x axis pointing down the leg to the sole. */
function leg(name: string, x: number): BoneDef {
  return {
    ...part(name, x, 5),
    rotation: Math.PI / 2,
    length: LEG_LENGTH,
  };
}

/** A slot drawing `attachment` on the bone of the same name. */
function drawn(name: string, attachment: string): SlotDef {
  return { name, bone: name, attachment };
}

/**
 * The pony. 'root' is where the hooves meet the ground and 'body' is
 * PonyView's rig container; slots follow PonyView's draw order. Skins:
 * 'default' is the art as drawn, and each coat has a skin of its own
 * frames (coatFrame), complete, so composeSkin(r, [coat]) dresses it. The
 * hats socket sits 6 px behind and 30 px above the head's centre and turns
 * with it.
 */
export const PONY: RigDef = {
  id: 'pony',
  bones: [
    { name: 'root', parent: null, x: 0, y: 0, rotation: 0, length: 0 },
    { ...part('body', 0, PONY_BODY_Y), parent: 'root' },
    part('tail', -63, -1),
    part('torso', 0, 0),
    part('head', 47, -27),
    leg('backLeg1', -31),
    leg('backLeg2', -40),
    leg('frontLeg1', 27),
    leg('frontLeg2', 36),
  ],
  slots: [
    drawn('tail', 'tail'),
    { ...drawn('backLeg1', 'straightLeg'), rgba: FAR_LEG_TINT },
    { ...drawn('frontLeg1', 'straightLeg'), rgba: FAR_LEG_TINT },
    drawn('torso', 'torso'),
    drawn('backLeg2', 'straightLeg'),
    drawn('frontLeg2', 'straightLeg'),
    drawn('head', 'head'),
  ],
  skins: {
    default: coatSkin('default'),
    ...Object.fromEntries(PONY_COATS.map((coat) => [coat, coatSkin(coat)])),
  },
  clips: {
    ...PONY_MOVES,
    ...PONY_KICKS,
    ...PONY_SPECIALS,
    headOn: PONY_ACTS.headOn,
  },
  sockets: {
    hats: { bone: 'head', x: -6, y: -30, rotation: 0 },
    hoof: {
      bone: 'backLeg2',
      x: LEG_LENGTH,
      y: 0,
      rotation: -Math.PI / 2,
    },
  },
};

/** Every frame the pony's skins draw, in every coat. */
export const PONY_FRAMES: ReadonlySet<string> = new Set(
  PONY_COATS.flatMap((coat) => [
    ...Object.values(ART).map((frame) => coatFrame(coat, frame)),
    ...PONY_FACES.map((face) => coatFrame(coat, `faces/${face}`)),
  ]),
);
