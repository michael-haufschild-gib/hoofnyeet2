import type { Texture } from 'pixi.js';
import type { UploadQueue } from '../../../../../packages/render/src/index';
import { KNOCKOUT_CUES } from '../../content/finish';
import { isGadget, type PerkId } from '../../sim/types/perk-ids';
import type { FuryArt } from '../art';
import { gearIcon, openingIcons, SHOE_SHEET } from '../pictures';
import { costumePath } from '../players/program';
import { PERK_CRIES } from './procs';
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
const JUNK = [
  { path: '/arcade/understudies.webp', size: 48, columns: 12, cells: 120 },
  { path: '/arcade/arcade-icons.webp', size: 160, columns: 3, cells: 9 },
  { path: '/arcade/kit-rally.webp', size: 192, columns: 3, cells: 6 },
] as const;
const SHEETS = [
  ...JUNK,
  { path: '/arcade/kit-surgery.webp', size: 256, columns: 3, cells: 6 },
] as const;

const LOOSE = [
  '/art/carnage/turnstile.webp',
  '/art/sprites/magnetic-horseshoe.webp',
  '/art/sprites/wing-right.webp',
  ...SOUVENIR_ART,
];

// The trophy enters first. The fountain, then the two judges, follow.
// The surgery sheet also mends wounds in combat and must already be bound.
const VERDICT = [
  SHOE_SHEET,
  ...JUNK.map((sheet) => sheet.path),
  costumePath('tribunal'),
  costumePath('objection'),
];

/** Only a machine or a proc can jump ahead of the nine newest distinct icons in combat. */
export function verdictPictures(perks: readonly PerkId[]) {
  const hidden = new Set([...VERDICT, ...SHELF.slice(-ATTIC.length), ...LOOSE]);
  const front = new Set(openingIcons(perks));
  for (const { id } of PERKS) {
    const path = gearIcon(id);
    if (!isGadget(id) && !PERK_CRIES[id] && !front.has(path)) hidden.add(path);
  }
  return hidden;
}

/** The final hit opens six spare frames before the prize shower. Skip missed offers after a stall. */
export function offerVerdict(
  art: FuryArt,
  uploads: Pick<UploadQueue<string>, 'stageBackdrop'>,
  age: number,
  stepped: number,
  hz: number,
) {
  const stride = Math.round((KNOCKOUT_CUES.coin * hz) / VERDICT.length);
  if (age % stride >= stepped) return;
  // The last buck can still borrow a screen-height aura after the kill.
  // Retire it once the kick settles, before the prize shower.
  const release = 2 * stride;
  const handoff = age >= release && age - stepped < release;
  const path = VERDICT[Math.floor(age / stride)];
  if (path && art.ready(path))
    uploads.stageBackdrop(art.get(path), handoff ? 'handoff' : 'prop');
}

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
function bounce(t: number, hop: number, peak: number, start = 0) {
  let from = 0;
  let span = hop;
  let height = peak;
  while (t > from + span && span > 0.1) {
    from += span;
    span *= 0.55;
    height *= 0.3;
  }
  const k = Math.min(1, (t - from) / span);
  if (from || !start) return 4 * height * k * (1 - k);
  // From the boss's belly, reaching the apex takes less time than falling all the way to the floor.
  const up = Math.sqrt(peak - start);
  const distance = up - (up + Math.sqrt(peak)) * k;
  return peak - distance * distance;
}

type Toss = {
  /** Where it starts, in world units. */
  x: number;
  y: number;
  /** Seconds to the first landing. */
  hop: number;
  size: number;
} & (
  | { from: 'boss'; order: number; across: number; rise: number }
  | { from: 'crowd'; reach: number; peak: number }
);

function toss(show: Show, texture: Texture, shot: Toss) {
  const sprite = pictureOf(texture, shot.size);
  const radius = Math.hypot(sprite.width, shot.size) * 0.5;
  const spin = (show.roll() - 0.5) * 14;
  const span = 2.4 + show.roll() * 0.8;
  // The breakup and the prizes share a clock so a hitch never skips the launch.
  const acts = shot.from === 'boss' ? show.extras : show.machinery;
  acts.play(span, sprite, (k) => {
    const t = k * span;
    const drift = 1 - Math.exp(-t * 1.8);
    if (shot.from === 'boss') {
      const { ground, board, zoom, span: width } = show.stage.layout;
      // Fit the spinning corners while the camera pulls back. Refit on rotation.
      const edge = Math.max(0, width - radius - 8);
      const room = (ground - board.bottom) / zoom - radius - shot.size / 2 - 12;
      const roof = Math.max(0, Math.min(470, room));
      const start = Math.min(roof, Math.max(0, -shot.y - shot.size / 2));
      const peak = start + (roof - start) * shot.rise;
      sprite.x = shot.x + (shot.across * edge - shot.x) * drift;
      sprite.y = -bounce(t, shot.hop, peak, start) - shot.size / 2;
    } else {
      sprite.x = shot.x + shot.reach * drift;
      sprite.y =
        shot.y * (1 - drift) - bounce(t, shot.hop, shot.peak) - shot.size / 2;
    }
    sprite.rotation = spin * drift;
    sprite.alpha = Math.min(1, (1 - k) * 5);
  });
  if (shot.from === 'boss') show.stage.world.addChildAt(sprite, shot.order);
}

/** A dead boss erupts: every piece of gear there is, and some junk. */
export function lootFountain(show: Show, x: number, y: number) {
  // Let a handful break through even a full Riverdance. Keep the fighters in front.
  const fighters = show.stage.world.getChildIndex(show.stage.actors);
  for (let i = 0; i < 40; i += 1) {
    const shelf = SHELF[Math.floor(show.roll() * SHELF.length)] ?? '';
    const texture = i % 4 === 3 ? junk(show) : show.art.get(shelf);
    toss(show, texture, {
      from: 'boss',
      order: i < 32 ? i : fighters + i,
      x,
      y,
      across: show.roll() * 2 - 1,
      hop: 0.7 + show.roll() * 0.6,
      rise: show.roll(),
      size: 34 + show.roll() * 30,
    });
  }
  show.cues.play('loot-coin');
}

/** The crowd shows its appreciation by throwing whatever it has on it. */
export function junkShower(show: Show) {
  const edge = show.stage.layout.span - 20;
  for (let i = 0; i < 26; i += 1)
    toss(show, junk(show), {
      from: 'crowd',
      x: (show.roll() * 2 - 1) * edge,
      y: -520 - show.roll() * 260,
      reach: (show.roll() - 0.5) * 60,
      hop: 0.5 + show.roll() * 0.3,
      peak: 40 + show.roll() * 60,
      size: 30 + show.roll() * 22,
    });
}
