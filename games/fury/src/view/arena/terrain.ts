import { Graphics } from 'pixi.js';
import { kitVerges, looseParts } from './paving/verge';
import { alongVerge, bank } from './paving/ink';
import { tourPrints } from './paving/index';
import { runningLane } from './running-lane';
import { random } from '../../../../../packages/core/src/index';
import {
  worldById,
  districtOf,
  type WorldId,
  type District,
} from '../../sim/content/worlds';

/** A chicken in the daisies or, if it's already gone, just its eggs. */
function roost(g: Graphics, x: number, y: number, i: number) {
  g.ellipse(x, y + 11, 38, 7).fill(0x518839);
  g.ellipse(x, y + 7, 30, 7).fill(0x39582c);
  if (i % 3 === 1 || i === 3) {
    g.ellipse(x - 10, y + 2, 8, 10)
      .ellipse(x + 7, y, 9, 12)
      .fill(0xffedab);
    g.ellipse(x - 12, y, 4, 6)
      .ellipse(x + 5, y - 3, 5, 7)
      .fill(0xfffce1);
  } else {
    const d = i % 2 ? 1 : -1;
    g.ellipse(x, y, 19, 16).fill(0xb96d37);
    g.ellipse(x, y - 2, 17, 15).fill(0xfff6cd);
    g.circle(x - d * 6, y - 16, 5)
      .circle(x + d, y - 19, 6)
      .fill(0xd7433a);
    g.circle(x - 5, y - 5, 2.7)
      .circle(x + 6, y - 5, 2.7)
      .fill(0x59283b);
    g.poly([x - 4, y, x + 6, y - 1, x + 2 * d, y + 6]).fill(0xf6932e);
  }
  for (const side of [-1, 1]) {
    const a = x + side * 14;
    g.poly([
      a - side * 12,
      y + 14,
      a - side * 3,
      y + 5,
      a + side * 4,
      y + 9,
      a + side * 14,
      y - 6,
      a + side * 11,
      y + 8,
      a + side * 24,
      y + 3,
      a + side * 15,
      y + 14,
    ]).fill(0x91ca36);
    g.poly([
      a + side * 8,
      y + 9,
      a + side * 14,
      y - 6,
      a + side * 11,
      y + 6,
    ]).fill(0xd8f165);
  }
}

function paintFarm(g: Graphics, rng: () => number) {
  bank(g, rng, { grain: 'meadow', ink: 0x244b35, light: 0xf7f668 });
  for (let i = 0; i < 22; i++) {
    const x = 16 + rng() * 992,
      y = 84 + rng() * (i < 7 ? 52 : 241);
    g.moveTo(x - 3, y)
      .quadraticCurveTo(x - 6, y - 10, x - 2, y - 14)
      .moveTo(x, y)
      .quadraticCurveTo(x + 3, y - 9, x + 6, y - 12)
      .stroke({ color: 0x355b2d, width: 2, alpha: 0.55 });
    if (i % 3 !== 0) continue;
    for (let k = 0; k < 5; k++)
      g.circle(
        x + Math.cos(k * 1.256) * 4,
        y - 13 + Math.sin(k * 1.256) * 4,
        3.3,
      );
    g.fill(i % 2 ? 0xffada0 : 0xfff7dd)
      .circle(x, y - 13, 2.3)
      .fill(0xdb8d41);
  }
  alongVerge(rng, (x, y, i) => roost(g, x, y, i), looseParts.farm);
}

/** Foil twists caught in pools of syrup. */
function paintCandy(g: Graphics, rng: () => number) {
  bank(g, rng, { grain: 'crumb', ink: 0x7f294f, light: 0xffe3ac });
  for (let i = 0; i < 32; i++) {
    const x = 16 + rng() * 992,
      y = 80 + rng() * 260;
    g.moveTo(x, y)
      .lineTo(x + 5 + rng() * 6, y - 4)
      .stroke({
        color: [0xffc265, 0xffe6ee, 0xadecc5, 0xf277a4][i % 4],
        width: 3,
      });
  }
  alongVerge(
    rng,
    (x, y, i) => {
      const mint = i % 2 ? 0x77ead7 : 0xffb956;
      g.ellipse(x, y + 8, 35, 7)
        .ellipse(x + 32, y + 13, 9, 3)
        .fill(0x943d6b);
      if (i === 3) {
        g.ellipse(x, y + 5, 24, 7).fill(0xf18086);
        g.ellipse(x, y + 3, 18, 5).fill(0xb24b71);
        return;
      }
      for (const d of [-1, 1]) {
        g.poly([
          x + d * 12,
          y,
          x + d * 32,
          y - 11,
          x + d * 29,
          y,
          x + d * 33,
          y + 9,
        ]).fill(mint);
        g.poly([x + d * 14, y + 1, x + d * 30, y - 3, x + d * 26, y + 3]).fill(
          0xd2526f,
        );
      }
      g.ellipse(x, y, 18, 14).fill(0x883560);
      g.ellipse(x, y - 2, 17, 13).fill(mint);
      g.poly([x - 9, y + 9, x - 1, y - 15, x + 8, y - 13, x, y + 11]).fill(
        0xe9486d,
      );
      g.ellipse(x - 5, y - 8, 7, 3).fill(0xfff6ce);
    },
    looseParts.candy,
  );
}

/** Torn admission stubs on worn boards. */
function paintCarnival(g: Graphics, rng: () => number) {
  bank(g, rng, { grain: 'crumb', ink: 0x341c4e, light: 0xffc490 });
  for (let x = 32; x < 1024; x += 64) {
    g.rect(x, 62, 3, 298).fill(0x513e76);
    g.rect(x + 3, 66, 2, 294).fill(0x9572ad);
    g.circle(x + 11, 76, 2.6)
      .circle(x - 8, 76, 2.6)
      .fill(0x463458);
  }
  alongVerge(rng, (x, y, i) => {
    g.poly([x - 29, y, x + 21, y - 12, x + 28, y + 12, x - 23, y + 20]).fill(
      0x433059,
    );
    g.poly([
      x - 31,
      y - 5,
      x + 20,
      y - 16,
      x + 18,
      y - 8,
      x + 27,
      y + 7,
      x - 25,
      y + 16,
    ]).fill(i % 2 ? 0xffbc54 : 0xf4827f);
    g.star(x - 9, y, 5, 9, 4).fill(0xb34e54);
    g.moveTo(x + 2, y - 9)
      .lineTo(x + 6, y + 8)
      .moveTo(x + 9, y - 7)
      .lineTo(x + 12, y + 4)
      .stroke({ color: 0x9c465a, width: 3 });
  });
}

/** Coffee rings, dog-eared memos and red stamps on carpet tiles. */
function paintOffice(g: Graphics, rng: () => number) {
  bank(g, rng, { grain: 'ice', ink: 0x15454d, light: 0xc4ebe4 });
  for (let x = 64; x < 1024; x += 128) g.rect(x, 63, 2, 297);
  for (let y = 94; y < 360; y += 64) g.rect(0, y, 1024, 2);
  g.fill({ color: 0x233d3d, alpha: 0.3 });
  alongVerge(
    rng,
    (x, y, i) => {
      const ring = x + (i % 2 ? -31 : 28);
      g.ellipse(ring, y + 6, 20, 10).stroke({
        color: 0x785640,
        width: 3,
        alpha: 0.55,
      });
      g.circle(ring + 16, y + 14, 4).fill(0x886749);
      g.poly([
        x - 21,
        y - 10,
        x + 13,
        y - 16,
        x + 21,
        y + 16,
        x - 12,
        y + 22,
      ]).fill(0x426d68);
      g.poly([
        x - 24,
        y - 14,
        x + 11,
        y - 20,
        x + 17,
        y + 11,
        x - 16,
        y + 18,
      ]).fill(0xffe3aa);
      g.poly([x + 4, y - 8, x + 11, y - 20, x + 13, y - 10]).fill(0xc59673);
      for (let j = 0; j < 3; j++)
        g.moveTo(x - 17 + j, y - 7 + j * 6).lineTo(x + 1 + j, y - 10 + j * 6);
      g.stroke({ color: 0x6c857d, width: 2 });
      g.star(x + 9, y + 6, 9, 9, 7).fill(0xbd3841);
      g.circle(x + 9, y + 6, 4).fill(0xff9166);
    },
    looseParts.office,
  );
}

/** The crust is thick enough for the mice to burrow under it. */
function paintMoon(g: Graphics, rng: () => number) {
  bank(g, rng, { grain: 'crumb', ink: 0x833628, light: 0xffec67 });
  for (let i = 0; i < 14; i++) {
    const x = 23 + rng() * 978,
      y = 83 + rng() * 255,
      r = 5 + rng() * 14;
    g.ellipse(x, y + 2, r + 1, r * 0.46).fill(0xffdc71);
    g.ellipse(x, y, r, r * 0.42).fill(0x965535);
  }
  alongVerge(rng, (x, y, i) => {
    g.ellipse(x, y + 5, 40, 14).fill(0xffde6b);
    g.ellipse(x, y + 1, 39, 14).fill(0xaf5531);
    g.ellipse(x, y + 4, 36, 11).fill(0x743542);
    if (i % 3 === 1) return;
    if (i % 2) {
      g.ellipse(x, y - 7, 28, 21).fill(0x493654);
      g.ellipse(x, y - 8, 26, 19).fill(0x89d7db);
      g.ellipse(x, y - 7, 23, 16).fill(0x416382);
      g.ellipse(x - 9, y - 24, 7, 2).fill(0xf9ffde);
    }
    for (const d of [-14, 14]) {
      g.circle(x + d, y - 9, 10).fill(0xe9c9d3);
      g.circle(x + d, y - 9, 6).fill(0xd67278);
    }
    g.ellipse(x, y, 16, 14).fill(0xffedf0);
    g.circle(x - 6, y - 3, 2.5)
      .circle(x + 6, y - 3, 2.5)
      .fill(0x4e2140);
    g.ellipse(x, y + 5, 5, 4).fill(0xd04f68);
  });
}

/** Spectral ducks afloat above the tiled floor. */
function paintAfterlife(g: Graphics, rng: () => number) {
  for (let x = 32; x < 1024; x += 64) g.rect(x, 64, 2, 296);
  for (let y = 64; y < 360; y += 48) g.rect(0, y, 1024, 2);
  g.fill({ color: 0xabeae3, alpha: 0.23 });
  bank(g, rng, { grain: 'water', ink: 0x1a556c, light: 0xdffff7 });
  alongVerge(rng, (x, y, i) => {
    const d = i % 2 ? -1 : 1;
    g.ellipse(x, y + 8, 42, 8).fill(0x3f8298);
    g.ellipse(x, y + 6, 32, 7).fill(0x95dcd0);
    g.ellipse(x, y + 5, 25, 5).fill(0x39788b);
    if (i % 3 === 1 || i === 3) {
      g.circle(x - 6, y - 8, 7)
        .circle(x + 6, y - 14, 4)
        .fill(0xb6f1da);
      if (i === 3) {
        g.ellipse(x + 12, y - 2, 14, 11).fill(0xffda69);
        g.poly([
          x + 9,
          y - 10,
          x + 4,
          y - 24,
          x + 13,
          y - 19,
          x + 22,
          y - 25,
          x + 16,
          y - 10,
        ]).fill(0xf08b3c);
      }
      return;
    }
    g.poly([x, y, x - d * 24, y - 11, x - d * 17, y + 3]).fill(0xffeca2);
    g.ellipse(x, y, 18, 10)
      .circle(x + d * 9, y - 10, 11)
      .fill(0xffda69);
    g.ellipse(x - d * 4, y - 1, 10, 6).fill(0xfff69b);
    g.ellipse(x + d * 20, y - 7, 7, 3).fill(0xd86935);
    g.circle(x + d * 10, y - 12, 2.5).fill(0x4d253b);
    g.ellipse(x + d * 9, y - 25, 11, 3).stroke({ color: 0xdbffff, width: 2.5 });
  });
}

const WORLD_SCENERY: Record<
  District,
  (g: Graphics, rng: () => number) => void
> = {
  farm: paintFarm,
  candy: paintCandy,
  carnival: paintCarnival,
  office: paintOffice,
  moon: paintMoon,
  afterlife: paintAfterlife,
  ...kitVerges,
};

/**
 * A 1024x360 tile of the world's ground, drawn once and repeated across the
 * track. The seed is fixed, so the same world always yields the same tile and
 * the scenery never shimmers between runs.
 */
export function terrainGraphic(id: WorldId, level = 0) {
  const g = new Graphics();
  const print = tourPrints[level];
  if (print) {
    print(g, random(7847 + level));
    return g;
  }
  g.rect(0, 0, 1024, 360).fill(worldById(id).ground);
  WORLD_SCENERY[districtOf(id)](g, random(7847));
  runningLane(g, id, random(1428));
  return g;
}
