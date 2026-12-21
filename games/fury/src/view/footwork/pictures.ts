import type { Texture } from 'pixi.js';
import { LOCAL_POWER } from '../../local-power';
import {
  FOOT_ENDS,
  FOOT_STARTS,
  powerAvailable,
  powerCount,
} from '../../sim/types/footwork';
import type { FuryState } from '../../sim/types/types';
import { commonPictures } from '../pictures';
import { bookSheets } from '../players/booking';
import { actorPath, costumePath } from '../players/program';

/** Each sheet is a dozen 288px cells, addressed by the stable family code. */
export const STUNT_SHEETS: Readonly<
  Record<(typeof FOOT_STARTS)[number], string>
> = {
  LLRR: '/arcade/cast/stunt-court.webp',
  LRRL: '/arcade/cast/stunt-table.webp',
  LLRLR: '/arcade/cast/stunt-clinic.webp',
  LRLRL: '/arcade/cast/stunt-service.webp',
  LLRRX: '/arcade/cast/stunt-circus.webp',
  LRLLX: '/arcade/cast/stunt-pipes.webp',
  LLXLL: '/arcade/cast/stunt-office.webp',
  LLXRR: '/arcade/cast/stunt-vhs.webp',
  LRXLL: '/arcade/cast/stunt-dinner.webp',
  LRXRR: '/arcade/cast/stunt-end.webp',
};

/** Twelve independently rigged pieces for the mercenary's recoil and belt feed. */
export const GUNNER_SHEET = '/arcade/cast/gunner.webp';

const SHEETS = [...Object.values(STUNT_SHEETS), GUNNER_SHEET];

/** Keep all joint coordinates and mesh UVs in the original 288px space regardless of the physical cell size. */
export function fitStuntCells(path: string, texture: Texture) {
  const { source } = texture;
  if (
    source.pixelWidth * 3 !== source.pixelHeight * 4 ||
    !SHEETS.includes(path)
  )
    return;
  source.resolution = source.pixelWidth / (4 * 288);
  texture.update();
}

const SHARED = [
  actorPath('sheep'),
  '/art/carnage/heart.webp',
  '/art/carnage/brain.webp',
  '/art/carnage/tooth.webp',
  '/art/carnage/splat.webp',
  '/art/carnage/droplet.webp',
  '/art/sprites/eye.webp',
  '/art/sprites/bone.webp',
];

/** The first act in a family brings its whole rig, including hidden props. */
export function billPictures(earned: number) {
  const families = FOOT_STARTS.slice(0, Math.ceil(earned / FOOT_ENDS.length));
  const pictures = families.map((family) => STUNT_SHEETS[family]);
  if (families.includes('LLXRR')) pictures.push(GUNNER_SHEET);
  // Pipes borrows the same cast as the last two families.
  if (families.includes('LRLLX')) pictures.push(costumePath('bunker'));
  if (families.includes('LRXLL'))
    pictures.push(costumePath('rotisserie'), costumePath('napalm'));
  return [...pictures, ...SHARED];
}

/** The full library for tooling and the local one-tap shuffle. */
export const FOOTWORK_PICTURES = billPictures(
  FOOT_STARTS.length * FOOT_ENDS.length,
);

/** A new ticket can run on the verdict before it appears in the book. */
export function arenaPages(s?: FuryState) {
  return !s || (LOCAL_POWER && powerAvailable(s.stop))
    ? FOOT_STARTS.length * FOOT_ENDS.length
    : powerCount(s.seed, s.stop + 1);
}

/** The verdict can play the next ticket. The stolen bench borrows court props only after that first lesson. */
export function arenaPictures(s?: FuryState) {
  const pages = arenaPages(s);
  const cast =
    pages === FOOT_STARTS.length * FOOT_ENDS.length
      ? FOOTWORK_PICTURES
      : billPictures(pages);
  return [...commonPictures(s), ...cast];
}

/** Take the smaller title claims immediately. Keep at most three large pages between
 * fetch and upload, even if all eleven could decode from cache in one turn. */
export async function prepareStuntPictures(
  pictures: readonly string[],
  load: (path: string) => Promise<unknown>,
) {
  const cast = new Set(pictures);
  const sheets = SHEETS.filter((sheet) => cast.delete(sheet));
  await Promise.all([...Array.from(cast, load), bookSheets(sheets, load)]);
}
