import type {
  Atlas,
  AtlasFrame,
} from '../../../../../../packages/render/src/index';
import { FINALE_FIT, FINALE_PAGES } from '../finale/pages.ts';

/** The camera center on narrow screens and the first row of the lane, as a fraction of the painting height. */
export const MIDWAY_FIT = {
  ...FINALE_FIT,
  17: { x: 930, ridge: 0.511 },
  18: { x: 886, ridge: 0.678 },
  19: { x: 949, ridge: 0.686 },
  20: { x: 902, ridge: 0.58 },
  29: { x: 867, ridge: 0.656 },
  30: { x: 925, ridge: 0.635 },
  31: { x: 920, ridge: 0.615 },
  32: { x: 1033, ridge: 0.524 },
} as const;

/** A later venue in the last eight stops of either return trip. */
export type MidwayLevel = keyof typeof MIDWAY_FIT;

/** Use the resolved venue level since the same realm visits different paintings. */
export function isMidwayLevel(level: number): level is MidwayLevel {
  return Object.hasOwn(MIDWAY_FIT, level);
}

// Each row packs left to right. A smaller print can retain the full-size painting's pivots.
const PAGES = {
  ...FINALE_PAGES,
  17: [
    [
      ['crust', 158, 110, 208, 144],
      ['lip', 110, 82, 146, 108],
    ],
    [
      ['toast', 60, 60],
      ['face', 50, 50],
      ['sleeve', 42, 42],
      ['boot', 38, 38],
      ['pole', 8, 58],
      ['pennant', 48, 30],
    ],
    [
      ['droplet', 20, 28],
      ['splat', 55, 40],
      ['glint', 32, 32],
      ['pool', 50, 26],
      ['line', 20, 5],
    ],
  ],
  18: [
    [
      ['ribs', 295, 99, 368, 124],
      ['canopy', 118, 92, 148, 115],
    ],
    [
      ['rail', 324, 72, 432, 96],
      ['curve', 121, 82, 180, 122],
    ],
    [
      ['jaw', 216, 154, 274, 196],
      ['skull', 70, 70],
      ['bones', 68, 68],
      ['arm', 46, 46],
      ['cap', 44, 44],
    ],
    [
      ['ring', 62, 62],
      ['duck', 44, 44],
      ['jet', 92, 44],
      ['spray', 75, 38],
      ['ripple', 100, 18],
      ['wet', 20, 20],
    ],
  ],
  19: [
    [
      ['hull', 478, 322, 640, 430],
      ['lid', 146, 191, 184, 241],
      ['mast', 8, 72],
      ['port', 20, 20],
    ],
    [
      ['wind', 49, 40],
      ['fly', 49, 40],
      ['chain', 12, 40],
      ['handle', 24, 32],
      ['roll', 54, 54],
      ['plunger', 50, 50],
      ['wake', 140, 20],
      ['plume', 96, 42],
      ['hinge', 162, 42, 251, 65],
    ],
  ],
  20: [
    [['cloche', 622, 202, 804, 266]],
    [
      ['counter', 506, 52, 714, 70],
      ['check', 71, 70],
      ['fold', 80, 73],
    ],
    [
      ['ketchup', 50, 50],
      ['mustard', 50, 50],
      ['grin', 42, 42],
      ['cry', 42, 42],
      ['spritz', 64, 64],
      ['limb', 38, 38],
      ['pickle', 68, 68],
      ['roller', 32, 32],
      ['gold', 63, 49],
      ['tray', 68, 44],
      ['strut', 60, 26],
    ],
  ],
  29: [
    [['rail', 473, 106, 582, 131]],
    [
      ['pink', 74, 72],
      ['cream', 74, 72],
      ['blue', 74, 72],
      ['amber', 74, 72],
      ['idler', 46, 46],
      ['shaft', 28, 28],
      ['eyes', 53, 53],
      ['kiss', 46, 46],
    ],
    [
      ['front', 160, 109, 200, 136],
      ['station', 115, 139, 186, 224],
      ['burst', 64, 64],
      ['spot', 29, 29],
      ['orb', 95, 95],
      ['helmet', 100, 68],
    ],
  ],
  30: [
    [
      ['shell', 214, 207, 278, 269],
      ['spokes', 178, 178],
    ],
    [
      ['hub', 66, 74],
      ['vapor', 72, 46],
      ['veil', 84, 65],
      ['mist', 52, 48],
      ['fall', 32, 42],
      ['halo', 58, 58],
    ],
    [
      ['wings', 58, 58],
      ['spirit', 54, 54],
      ['cascade', 40, 42],
      ['belly', 50, 50],
      ['shade', 64, 79, 194, 256],
      ['horn', 110, 87, 119, 94],
    ],
  ],
  31: [
    [
      ['paddle', 178, 178],
      ['pipe', 108, 153, 122, 173],
      ['egg', 85, 113],
    ],
    [
      ['suds', 162, 162],
      ['hand', 72, 72],
      ['crest', 103, 103],
      ['spray', 42, 63],
    ],
    [
      ['glint', 42, 53],
      ['stream', 24, 54],
      ['foam', 47, 47],
      ['wet', 16, 18],
    ],
  ],
  32: [
    [
      ['scope', 121, 106, 124, 109],
      ['tube', 122, 102, 130, 114],
      ['pin', 86, 86, 92, 92],
    ],
    [
      ['shutter', 52, 146, 56, 163],
      ['other', 52, 146, 56, 163],
      ['cup', 116, 100, 137, 118],
      ['orb', 94, 94],
    ],
    [
      ['finial', 68, 47],
      ['syrup', 30, 47],
      ['pepper', 11, 11],
      ['spritz', 68, 68],
      ['brow', 54, 54],
      ['gasp', 48, 48],
    ],
  ],
} as const;

/** The exact labels shared by each venue's rig and its art cutter. */
export type MidwayPiece = (typeof PAGES)[MidwayLevel][number][number][0];

/** One compact page per venue, with a single lifetime for all its sprites. */
export type MidwaySheet = Atlas<MidwayPiece>;

/** Compute the same guttered frames for the packer and the live stage. */
export function midwayPage(level: MidwayLevel) {
  const frames = new Map<MidwayPiece, AtlasFrame>();
  let width = 0;
  let y = 2;
  for (const row of PAGES[level]) {
    let x = 2;
    let height = 0;
    for (const tile of row) {
      const [name, w, h] = tile;
      const frame =
        tile.length === 5
          ? { x, y, w, h, logicalW: tile[3], logicalH: tile[4] }
          : { x, y, w, h };
      frames.set(name, frame);
      x += w + 3;
      height = Math.max(h, height);
    }
    width = Math.max(width, x);
    y += height + 3;
  }
  return {
    width: Math.ceil(width / 4) * 4,
    height: Math.ceil(y / 4) * 4,
    frames,
  };
}
