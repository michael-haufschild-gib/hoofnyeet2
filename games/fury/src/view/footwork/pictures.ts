import type { Texture } from 'pixi.js';
import type { FOOT_STARTS } from '../../sim/types/footwork';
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

/** Practice and play need the whole bill, including the props borrowed from other gags. */
export const FOOTWORK_PICTURES: readonly string[] = [
  ...SHEETS,
  actorPath('sheep'),
  costumePath('rotisserie'),
  costumePath('napalm'),
  costumePath('bunker'),
  '/art/carnage/heart.webp',
  '/art/carnage/brain.webp',
  '/art/carnage/tooth.webp',
  '/art/carnage/splat.webp',
  '/art/carnage/droplet.webp',
  '/art/sprites/eye.webp',
  '/art/sprites/bone.webp',
];

/** Take the smaller title claims immediately. Keep at most three large pages between
 * fetch and upload, even if all eleven could decode from cache in one turn. */
export async function prepareStuntPictures(
  others: readonly string[],
  load: (path: string) => Promise<unknown>,
) {
  const cast = new Set([...others, ...FOOTWORK_PICTURES]);
  for (const sheet of SHEETS) cast.delete(sheet);
  await Promise.all([...Array.from(cast, load), bookSheets(SHEETS, load)]);
}
