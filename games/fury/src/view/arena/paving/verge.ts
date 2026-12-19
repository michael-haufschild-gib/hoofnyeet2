import type { Graphics } from 'pixi.js';
import type { CommonArt } from '../../art';
import type { WorldId } from '../../../sim/content/worlds';
import type { TourWorld } from '../tour-ground';
import { alongVerge, bank, type RoadPrint } from './ink';

/** What can be jolted free, and where its printed seat lives. */
export interface LoosePart {
  art: CommonArt;
  x: number;
  y: number;
  rise: number;
  width: number;
  height: number;
  tilt: number;
}

/** A loose piece sits on a printed prop. Negative x puts it in the previous tile. */
export const looseParts: Partial<Record<WorldId, LoosePart>> = {
  farm: {
    art: 'sprites/crown',
    x: 173,
    y: 111,
    rise: 20,
    width: 26,
    height: 21,
    tilt: -0.23,
  },
  candy: {
    art: 'carnage/tooth',
    x: -186,
    y: 106,
    rise: 5,
    width: 25,
    height: 30,
    tilt: 0.23,
  },
  office: {
    art: 'carnage/brain',
    x: 148,
    y: 106,
    rise: 11,
    width: 34,
    height: 28,
    tilt: -0.17,
  },
  feast: {
    art: 'carnage/sausage',
    x: -161,
    y: 109,
    rise: 6,
    width: 43,
    height: 22,
    tilt: 0.08,
  },
  jurassic: {
    art: 'sprites/bone',
    x: 184,
    y: 103,
    rise: 8,
    width: 39,
    height: 21,
    tilt: -0.83,
  },
};

// Keep the first row in view on crops that reveal only a sliver of the field.
function scatter(
  palette: Parameters<typeof bank>[2],
  draw: (
    g: Graphics,
    x: number,
    y: number,
    rng: () => number,
    i: number,
  ) => void,
  seat?: LoosePart,
): RoadPrint {
  return (g, rng) => {
    bank(g, rng, palette);
    alongVerge(rng, (x, y, i) => draw(g, x, y, rng, i), seat);
  };
}

/** Starfish, sauce, tar, sheet music, villi and stardust under their tracks. */
export const kitVerges: Record<TourWorld, RoadPrint> = {
  reef: scatter(
    { grain: 'water', ink: 0x0e404f, light: 0x76f8d1 },
    (g, x, y, rng) => {
      const turn = rng() * 1.8;
      g.ellipse(x, y + 11, 32, 7).fill(0x0d717c);
      g.star(x, y + 2, 5, 23, 10, turn).fill(0x144e60);
      g.star(x, y, 5, 22, 10, turn).fill(0xf88c73);
      g.star(x, y - 2, 5, 14, 8, turn).fill(0xffc976);
      g.circle(x - 3, y - 2, 2)
        .circle(x + 3, y - 2, 2)
        .fill(0x994654);
      g.circle(x + 24, y + 5, 5)
        .circle(x + 30, y - 6, 3)
        .fill(0x7eefd4);
    },
  ),
  feast: scatter(
    { grain: 'crumb', ink: 0x572232, light: 0xffb564 },
    (g, x, y, rng) => {
      g.ellipse(x + 1, y + 7, 34, 10).fill(0x853338);
      g.moveTo(x - 31, y + 12)
        .lineTo(x - 37, y - 9)
        .moveTo(x + 33, y + 12)
        .lineTo(x + 39, y - 9)
        .stroke({ color: 0xe1b990, width: 4, cap: 'round' });
      g.ellipse(x + 39, y - 8, 6, 9).fill(0xffdbb8);
      g.moveTo(x - 41, y - 11)
        .lineTo(x - 39, y - 3)
        .lineTo(x - 32, y - 4)
        .lineTo(x - 34, y - 12)
        .stroke({ color: 0xffdbb8, width: 3 });
      g.ellipse(x, y + 2, 25, 11).fill(0x6c3238);
      g.ellipse(x, y, 24, 10).fill(0xe29a65);
      g.ellipse(x, y, 19, 6).fill(0xffddac);
      const dx = x + rng() * 13;
      g.ellipse(dx, y, 10, 5)
        .circle(dx + 11, y + 4, 4)
        .circle(dx + 17, y + 8, 2)
        .fill(0xd33f4f);
      g.ellipse(dx - 3, y - 2, 4, 1.5).fill(0xff8c7d);
    },
    looseParts.feast,
  ),
  jurassic: scatter(
    { grain: 'meadow', ink: 0x30371f, light: 0xe7e452 },
    (g, x, y, rng, i) => {
      const w = 27 + rng() * 13;
      g.ellipse(x, y, w + 3, 12).fill(0xaeae50);
      g.ellipse(x, y, w, 9).fill(0x493341);
      g.circle(x + 4, y - 7, 7)
        .circle(x - 10, y - 3, 5)
        .fill(0x513a53);
      g.circle(x + 2, y - 9, 2)
        .circle(x - 11, y - 5, 1.5)
        .fill(0xb2898c);
      if (i === 0) return;
      g.moveTo(x + 11, y + 3)
        .lineTo(x + 31, y - 14)
        .stroke({ color: 0xffdea2, width: 7 });
      g.circle(x + 29, y - 16, 5)
        .circle(x + 34, y - 11, 5)
        .fill(0xffdea2);
    },
    looseParts.jurassic,
  ),
  opera: scatter(
    { grain: 'ice', ink: 0x331932, light: 0xf48479 },
    (g, x, y, rng) => {
      for (let i = -1; i <= 1; i++)
        g.moveTo(x - 39, y + 8 * i + 5).quadraticCurveTo(
          x,
          y + 8 * i - 13,
          x + 38,
          y + 8 * i,
        );
      g.stroke({ color: 0x9a4660, width: 2 });
      const z = y - 4 - rng() * 6;
      g.moveTo(x, y + 5)
        .lineTo(x, y - 11)
        .lineTo(x + 15, z - 10)
        .lineTo(x + 15, z + 6)
        .stroke({ color: 0xffb371, width: 5 });
      g.ellipse(x - 4, y + 5, 7, 5)
        .ellipse(x + 11, z + 6, 7, 5)
        .fill(0xe6805c);
      g.star(x + 23, y + 10, 4, 6, 2).fill(0xffbf69);
    },
  ),
  gut: scatter(
    { grain: 'water', ink: 0x7a1845, light: 0xffbdad },
    (g, x, y, rng) => {
      const h = 8 + rng() * 17;
      g.ellipse(x, y + 6, 28, 10).fill(0x943058);
      g.roundRect(x - 21, y, 42, 10, 5).fill(0xe56578);
      g.roundRect(x - 10, y + 5 - h, 19, h, 9).fill(0xe56578);
      g.ellipse(x - 3, y + 13 - h, 3, 5).fill(0xffb19b);
      g.circle(x + 19, y - 6, 6)
        .circle(x + 27, y - 17, 3)
        .fill(0xb5d936);
      g.circle(x - 3, y + 7 - h, 2)
        .circle(x + 3, y + 8 - h, 2)
        .fill(0x702242);
    },
  ),
  clock: scatter(
    { grain: 'ice', ink: 0x333269, light: 0xe2c2ff },
    (g, x, y, rng, i) => {
      g.star(x, y + 3, 10, 25, 18).fill(0x524277);
      g.star(x, y, 10, 24, 17).fill(0xc27b58);
      g.circle(x, y, 17).fill(0xe3a969);
      g.circle(x, y, 15).fill(0x59497f);
      if (i % 2) {
        g.star(x, y, 8, 14, 9).fill(0xffde76);
        g.circle(x, y, 7).fill(0xff9754);
      } else {
        g.circle(x - 4, y - 3, 11).fill(0xe7ac78);
        g.circle(x + 2, y - 6, 9).fill(0x59497f);
      }
      g.star(x + 20, y - 5, 4, 6 + rng() * 6, 3).fill(0xffdd8b);
    },
  ),
};
