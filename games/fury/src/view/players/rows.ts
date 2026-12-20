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
]);
const FACES = new Set<SheetId>([
  'broadside',
  'springs',
  'sprung',
  'laundry',
  'cast/op-ed',
  'crew',
  'discotheque',
]);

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

/** One visiting actor can keep a single row instead of a six- or twelve-cell page.
 * Retire it before another stop can request different pixels of the same file. */
export function actorCrops(
  route: readonly RealmId[],
  stop: number,
  actors: ReadonlySet<ActorId>,
) {
  const booked = new Map<string, Frame>();
  // The next cast can mount before the old one leaves. At rest a reservation
  // can survive one more stop. Both neighbours must accept the full page.
  const shared = new Set([
    stageParts(venueAt(route, stop).level),
    ...stopArt(route, stop + 1),
    ...stopArt(route, stop + 2),
  ]);
  function add(path: string, frame: Frame) {
    if (booked.has(path)) {
      shared.add(path);
      booked.delete(path);
    } else if (!shared.has(path)) booked.set(path, frame);
  }
  for (const actor of actors) {
    const suit = PARTS.get(actor);
    if (suit && SUITS.has(suit.page)) {
      const [y, h] = strip(suit.offset / 4, 3, 144);
      add(costumePath(suit.page), { x: 0, y, w: 576, h });
    }
    const art = actorDef(actor).art;
    if ('sheet' in art && FACES.has(art.sheet)) {
      const size = SHEETS[art.sheet];
      const [x, w] = strip(art.cell % 3, 3, size);
      const [y, h] = strip(Math.floor(art.cell / 3), 2, size);
      add(sheetPath(art.sheet), { x, y, w, h });
    }
  }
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
