import { Rectangle, type Texture } from 'pixi.js';
import type { Frame } from '../../../../../packages/assets/src/index';
import { bitmapTexture } from '../../../../../packages/render/src/index';
import { fitStuntCells } from '../footwork/pictures';
import { entryTime } from '../../sim/chart/compose';
import type { FuryState } from '../../sim/types/types';
import { venueAt } from '../../sim/content/venues';
import type { RealmId } from '../../sim/content/realms';
import {
  actorDef,
  SHEETS,
  type ActorId,
  type SheetId,
} from '../../sim/content/roster';
import { PARTS } from './directory';
import {
  actorPath,
  costumePath,
  sheetPath,
  stopArt,
  stageParts,
  tinyScenery,
  type PartSheet,
} from './program';

// Wardrobe and actor() are the only readers of these pages. Other sheets
// also lend parts to scenery, opening gags and deaths outside the cast list.
const SUITS = new Set<PartSheet>([
  'parade',
  'scissors',
  'wound',
  'found',
  'disco',
  'hottakes',
  'egged',
  'meltdown',
  'handoff',
  'freight',
  'ringside',
]);
const FACES = new Set<SheetId>([
  'broadside',
  'springs',
  'sprung',
  'laundry',
  'cast/op-ed',
  'crew',
  'discotheque',
  'laboratory',
  'supper',
  'specimens',
  'birdbrain',
  'bearers',
  'carried',
]);

// Keep one pixel beyond each inside edge for bilinear filtering.
const TOUR_CROPS = new Map<string, Frame>([
  // The only streetlight portrait is Smooch, cell two.
  [sheetPath('streetlight'), { x: 511, y: 0, w: 257, h: 257 }],
  // Plague and the umbrella frog share the lower strip.
  ['/arcade/weather.webp', { x: 257, y: 241, w: 760, h: 238 }],
  // The soprano's shoes end at row 440. Loot throws ten rows of twelve.
  ['/arcade/bandwagon.webp', { x: 0, y: 0, w: 512, h: 441 }],
  ['/arcade/understudies.webp', { x: 0, y: 0, w: 576, h: 481 }],
]);

/** A phone can trim pages shared by adjacent stops only when every act
 * fits in the same rectangle. Other cuts belong to one stop's cast. */
export function uploadCrop(path: string, mobile: boolean, actor?: Frame) {
  return mobile ? (actor ?? TOUR_CROPS.get(path)) : undefined;
}

/** The texture keeps its file identity through trims, stage handoff and recovery. */
export function pictureSheet(bitmap: ImageBitmap, path: string) {
  const texture = bitmapTexture(bitmap, path);
  fitStuntCells(path, texture);
  if (tinyScenery(path)) {
    texture.source.autoGenerateMipmaps = true;
    texture.source.mipmapFilter = 'linear';
  }
  return texture;
}

/** Map a rectangle in the original page to its uploaded pixels. A clamped
 * sampler would otherwise paint the wrong costume across a missing cell. */
export function sheetFrame(
  path: string,
  crop: Frame | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  if (!crop) return new Rectangle(x, y, w, h);
  const left = x - crop.x;
  const top = y - crop.y;
  if (left < 0 || top < 0 || left + w > crop.w || top + h > crop.h)
    throw new RangeError(
      `[AGENT FIX]: ${path} needs another cell. Include the actor in stopArt or mount the whole page.`,
    );
  return new Rectangle(left, top, w, h);
}

// A one-pixel gutter preserves the original samples at bilinear edges.
function strip(index: number, count: number, size: number) {
  const offset = index * size;
  const start = Math.max(0, offset - 1);
  const end = Math.min(count * size, offset + size + 1);
  return [start, end - start] as const;
}

function span(a: Frame | undefined, b: Frame): Frame {
  if (!a) return b;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    w: Math.max(a.x + a.w, b.x + b.w) - x,
    h: Math.max(a.y + a.h, b.y + b.h) - y,
  };
}

// A crossing mounts the next cast before the old one retires. At rest
// reservations can bridge one empty stop. If the page could stay mounted
// beyond these three casts, keep it whole, including on short looping tours.
function sharedPages(
  route: readonly RealmId[],
  stop: number,
  cast: Set<ActorId>,
) {
  const next = stopArt(route, stop + 1, 'all', cast);
  const second = stopArt(route, stop + 2, 'all', cast);
  const third = stopArt(route, stop + 3);
  const fourth = stopArt(route, stop + 4);
  const whole = new Set([
    stageParts(venueAt(route, stop).level),
    stageParts(venueAt(route, stop + 1).level),
    stageParts(venueAt(route, stop + 2).level),
  ]);
  for (const path of next) if (third.has(path)) whole.add(path);
  for (const path of second)
    if (third.has(path) || fourth.has(path)) whole.add(path);
  // A plucked peacock tosses the two loose cells beside its portrait.
  if (cast.has('peacock')) whole.add(sheetPath('birdbrain'));
  return whole;
}

function actorCells(
  actor: ActorId,
  add: (path: string, cell: Frame, width: number, height: number) => void,
) {
  const suit = PARTS.get(actor);
  if (suit && SUITS.has(suit.page)) {
    const [y, h] = strip(suit.offset / 4, 3, 144);
    add(costumePath(suit.page), { x: 0, y, w: 576, h }, 576, 432);
  }
  const art = actorDef(actor).art;
  if ('sheet' in art && FACES.has(art.sheet)) {
    const size = SHEETS[art.sheet];
    const [x, w] = strip(art.cell % 3, 3, size);
    const [y, h] = strip(Math.floor(art.cell / 3), 2, size);
    add(sheetPath(art.sheet), { x, y, w, h }, 3 * size, 2 * size);
  }
}

/** One guarded rectangle per actor page for its entire stay on stage. */
export function actorCrops(
  route: readonly RealmId[],
  stop: number,
  actors: ReadonlySet<ActorId>,
) {
  const booked = new Map<string, Frame>();
  const cast = new Set(actors);
  const whole = sharedPages(route, stop, cast);
  function add(path: string, cell: Frame, width: number, height: number) {
    if (whole.has(path)) return;
    const frame = span(booked.get(path), cell);
    if (frame.w === width && frame.h === height) {
      whole.add(path);
      booked.delete(path);
      return;
    }
    booked.set(path, frame);
  }
  function extend(path: string, cell: Frame, width: number, height: number) {
    if (booked.has(path)) add(path, cell, width, height);
  }
  for (const actor of cast) actorCells(actor, actors.has(actor) ? add : extend);
  return booked;
}

/** Release slices before their atlas leaves, including pages cropped for a single act. */
export function retireSheetCells(
  cells: Map<string, Texture>,
  claims: ReadonlyMap<string, { shared: boolean }>,
  keep: ReadonlySet<string>,
) {
  for (const [key, texture] of cells) {
    const path = texture.source.label;
    const claim = claims.get(path);
    if (claim && !claim.shared && !keep.has(path)) {
      cells.delete(key);
      texture.destroy(false);
    }
  }
}

/** The dissolve can hold both paintings through the intro. Use the actual
 * first second of arrivals for spare draws before the lead walks on. */
export function queueEntrants(waiting: Set<string>, s: FuryState) {
  if (s.phase !== 'wave') return 0;
  waiting.clear();
  const lead = s.chart[0];
  if (!lead || s.wave || s.enemies.length) return 0;
  const entrance = entryTime(lead);
  for (const note of s.chart) {
    if (entryTime(note) > entrance + 1) break;
    const parts = PARTS.get(note.actor);
    if (parts) waiting.add(costumePath(parts.page));
    waiting.add(actorPath(note.actor));
  }
  return entrance;
}
