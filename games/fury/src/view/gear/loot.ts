import type { Texture } from 'pixi.js';
import { SOUVENIR_ART } from '../../sim/gear/tour';
import { PERKS } from '../../sim/gear/perks';
import type { Show } from '../show';
import { pictureOf } from './acts';

/** Gear no shop sells any more. A dead boss still coughs it up. */
const ATTIC = ['balloon', 'hatch', 'loose', 'rat', 'sneeze', 'tram', 'wings'];

/** Every icon in the gear cupboard. */
const SHELF = [...PERKS.map((perk) => perk.id), ...ATTIC].map(
  (id) => '/arcade/gear/' + id + '.webp',
);

/** Sheets of small junk: cell size, columns and how many cells are worth throwing. */
const SHEETS = [
  { path: '/arcade/understudies.webp', size: 48, columns: 12, cells: 120 },
  { path: '/arcade/arcade-icons.webp', size: 160, columns: 3, cells: 9 },
  { path: '/arcade/kit-rally.webp', size: 192, columns: 3, cells: 6 },
  { path: '/arcade/kit-surgery.webp', size: 256, columns: 3, cells: 6 },
] as const;

const LOOSE = [
  '/art/carnage/turnstile.webp',
  '/art/sprites/magnetic-horseshoe.webp',
  '/art/sprites/wing-right.webp',
  ...SOUVENIR_ART,
];

/** Pictures to fetch ahead of the first dead boss. */
export const LOOT_ART = [...SHELF, ...SHEETS.map((s) => s.path), ...LOOSE];

/** One piece of junk off the sheets, or now and then something bigger. */
function junk(show: Show): Texture {
  const pick = Math.floor(show.roll() * (SHEETS.length * 3 + LOOSE.length));
  const sheet = SHEETS[Math.floor(pick / 3)];
  if (!sheet) return show.art.get(LOOSE[pick - SHEETS.length * 3] ?? '');
  const cell = Math.floor(show.roll() * sheet.cells);
  const { size, columns } = sheet;
  const x = (cell % columns) * size;
  return show.art.frame(
    sheet.path,
    x,
    Math.floor(cell / columns) * size,
    size,
    size,
  );
}

/** Height of something thrown up at t = 0 that keeps bouncing, lower each time. */
function bounce(t: number, hop: number, peak: number) {
  let from = 0;
  let span = hop;
  let height = peak;
  while (t > from + span && span > 0.1) {
    from += span;
    span *= 0.55;
    height *= 0.3;
  }
  const k = Math.min(1, (t - from) / span);
  return 4 * height * k * (1 - k);
}

interface Toss {
  /** Where it starts, in world units. */
  x: number;
  y: number;
  /** How far sideways it ends up. */
  reach: number;
  /** Seconds its first bounce lasts, and how high that goes. */
  hop: number;
  peak: number;
  size: number;
}

function toss(show: Show, texture: Texture, shot: Toss) {
  const sprite = pictureOf(texture, shot.size);
  const spin = (show.roll() - 0.5) * 14;
  const span = 2.4 + show.roll() * 0.8;
  // The award shower and forty bouncing prizes leave the victory rear visible.
  show.machinery.play(span, sprite, (k) => {
    const t = k * span;
    const drift = 1 - Math.exp(-t * 1.8);
    const up = bounce(t, shot.hop, shot.peak) + shot.size / 2;
    sprite.position.set(shot.x + shot.reach * drift, shot.y * (1 - drift) - up);
    sprite.rotation = spin * drift;
    sprite.alpha = Math.min(1, (1 - k) * 5);
  });
}

/** A dead boss erupts: every piece of gear there is, and some junk. */
export function lootFountain(show: Show, x: number) {
  const edge = show.stage.layout.span - 30;
  for (let i = 0; i < 40; i += 1) {
    const shelf = SHELF[Math.floor(show.roll() * SHELF.length)] ?? '';
    const texture = i % 4 === 3 ? junk(show) : show.art.get(shelf);
    toss(show, texture, {
      x,
      y: 0,
      reach: (show.roll() * 2 - 1) * edge - x,
      hop: 0.7 + show.roll() * 0.6,
      peak: 170 + show.roll() * 300,
      size: 34 + show.roll() * 30,
    });
  }
  show.cues.play('loot-coin');
  show.cues.play('loot-applause');
}

/** The crowd shows its appreciation by throwing whatever it has on it. */
export function junkShower(show: Show) {
  const edge = show.stage.layout.span - 20;
  for (let i = 0; i < 26; i += 1)
    toss(show, junk(show), {
      x: (show.roll() * 2 - 1) * edge,
      y: -520 - show.roll() * 260,
      reach: (show.roll() - 0.5) * 60,
      hop: 0.5 + show.roll() * 0.3,
      peak: 40 + show.roll() * 60,
      size: 30 + show.roll() * 22,
    });
}
