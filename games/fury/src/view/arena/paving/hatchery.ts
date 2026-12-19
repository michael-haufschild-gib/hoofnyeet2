import type { Graphics } from 'pixi.js';
import { alongVerge, lay, sheen, slabs, type RoadPrint } from './ink';

function broken(g: Graphics, x: number, y: number, i: number) {
  g.ellipse(x, y + 6, 43, 12).fill(0x95512b);
  g.ellipse(x - 3, y + 3, 30, 12)
    .ellipse(x + 16, y, 17, 10)
    .circle(x + 31, y + 6, 6)
    .fill(0xffebac);
  g.ellipse(x, y - 1, 17, 10).fill(0xd96128);
  g.ellipse(x - 1, y - 4, 16, 8).fill(0xffaa19);
  g.ellipse(x - 5, y - 7, 7, 3).fill(0xffdd5e);
  const k = i % 2 ? -1 : 1;
  g.poly([
    x + 16 * k,
    y - 14,
    x + 25 * k,
    y - 19,
    x + 35 * k,
    y - 16,
    x + 39 * k,
    y - 8,
    x + 32 * k,
    y - 11,
    x + 27 * k,
    y - 7,
    x + 21 * k,
    y - 13,
  ]).fill(0xfff4c5);
}

const belt: RoadPrint = (g, roll) => {
  lay(g, roll, {
    grain: 'crumb',
    ink: 0x532b38,
    floor: 0xffbe41,
    light: 0xffe771,
    edge: 0x42546e,
    field: 0xb97539,
  });
  sheen(g, roll, 0xcc5322, 0xffdb7e);
  for (let x = 32; x < 1024; x += 64) {
    g.poly([x - 20, 3, x - 16, 3, x - 2, 35, x - 6, 35]).fill(0xe1902d);
    g.poly([x - 16, 3, x - 13, 3, x + 1, 35, x - 2, 35]).fill(0xffdb5d);
    g.circle(x + 11, 29, 2.5)
      .circle(x - 5, 9, 2.5)
      .fill(0xcf812c);
    g.rect(x - 29, 39, 58, 4).fill(0x7e8ea0);
    g.circle(x, 51, 15).fill(0x342436);
    g.circle(x, 50, 11).fill(0x998496);
    g.circle(x - 1, 48, 9).fill(0xb2c0bc);
    g.circle(x, 50, 6).fill(0x784337);
    g.circle(x - 1, 49, 4).fill(0xffbd48);
  }
  alongVerge(roll, (x, y, i) => broken(g, x, y, i));
};

function record(g: Graphics, x: number, y: number, i: number) {
  g.ellipse(x, y + 6, 42, 13).fill(0x237f91);
  g.ellipse(x, y, 38, 16).fill(0x303356);
  g.ellipse(x, y, 29, 12).stroke({ color: 0x58759a, width: 2 });
  g.ellipse(x, y, 21, 9).stroke({ color: 0x517f94, width: 2 });
  g.poly([x, y, x + 21, y - 12, x + 30, y - 9])
    .poly([x, y, x - 20, y + 12, x - 30, y + 9])
    .fill(0x7fa5ae);
  g.ellipse(x, y, 13, 7).fill(i % 2 ? 0xffbb71 : 0xf5827d);
  g.ellipse(x, y, 4, 2).fill(0x48355b);
  g.ellipse(x - 31, y + 12, 18, 2)
    .ellipse(x + 21, y + 15, 23, 3)
    .fill(0x98ead5);
}

const souls: RoadPrint = (g, roll) => {
  lay(g, roll, {
    grain: 'water',
    ink: 0x21637a,
    floor: 0x8be6d9,
    light: 0xfdf6c6,
    edge: 0x51b5bc,
    field: 0x48bcbf,
  });
  sheen(g, roll, 0x2a929e, 0xfdfff6);
  slabs(g, 0x52c5bb, 0xdbf8ea);
  for (let x = 64; x < 1024; x += 128) {
    for (const side of [-1, 1]) {
      const a = x + side * 8;
      for (let j = 0; j < 3; j++) {
        g.moveTo(a, 48 + j * 6)
          .quadraticCurveTo(
            x + side * (49 - j * 10),
            55 + j * 6,
            x + side * (59 - j * 10),
            33 + j * 11,
          )
          .lineTo(a, 39 + j * 7)
          .fill(j === 1 ? 0xdbefe4 : 0xfff8e5);
      }
    }
    g.ellipse(x, 49, 13, 18).fill(0x87513a);
    g.ellipse(x - 1, 48, 11, 16).fill(0xffbc47);
    g.ellipse(x - 5, 43, 4, 7).fill(0xfff8b9);
  }
  alongVerge(roll, (x, y, i) => record(g, x, y, i));
};

function wash(g: Graphics, x: number, y: number, i: number) {
  g.ellipse(x, y + 12, 37, 12).fill(0x206385);
  if (i % 3 === 1) {
    g.poly([
      x - 23,
      y - 14,
      x - 11,
      y - 6,
      x,
      y - 20,
      x + 10,
      y - 6,
      x + 22,
      y - 16,
      x + 17,
      y + 8,
      x - 18,
      y + 8,
    ]).fill(0xe98638);
    g.rect(x - 18, y + 1, 36, 6).fill(0xffdc5c);
    g.circle(x, y - 4, 5).fill(0xe0466a);
  } else {
    g.roundRect(x - 11, y - 17, 20, 29, 7)
      .roundRect(x - 9, y + 1, 28, 13, 6)
      .fill(i % 2 ? 0xee8762 : 0xd1f9ca);
    g.rect(x - 11, y - 11, 20, 5).fill(0xc14264);
  }
  g.ellipse(x + 7, y + 13, 29, 7)
    .circle(x - 13, y + 9, 10)
    .circle(x - 25, y + 12, 7)
    .circle(x + 20, y + 5, 9)
    .fill(0xc5f7ed);
  g.circle(x - 15, y + 6, 5)
    .circle(x + 18, y + 2, 4)
    .circle(x + 30, y - 8, 4)
    .fill(0xfffcda);
}

const washhouse: RoadPrint = (g, roll) => {
  lay(g, roll, {
    grain: 'water',
    ink: 0x305372,
    floor: 0xe7f3dc,
    light: 0xfff7d5,
    edge: 0x77ccb8,
    field: 0x478ba5,
  });
  slabs(g, 0x82b7aa, 0xfbffed, 64);
  sheen(g, roll, 0x599598, 0xfffefa);
  for (let x = 64; x < 1024; x += 128) {
    g.roundRect(x - 56, 44, 24, 9, 3).fill(0xffd27d);
    g.circle(x + 45, 48, 5).fill(0xe95752);
    g.circle(x, 51, 20).fill(0x23476a);
    g.circle(x - 1, 50, 16).fill(0xe6c084);
    g.circle(x - 1, 50, 13).fill(0x23698b);
    g.ellipse(x, 55, 11, 7)
      .circle(x - 6, 51, 4)
      .fill(0x67d9da);
    g.circle(x - 6, 45, 4)
      .circle(x + 5, 52, 3)
      .fill(0xe6fffb);
  }
  alongVerge(roll, (x, y, i) => wash(g, x, y, i));
};

function butter(g: Graphics, x: number, y: number, i: number) {
  g.ellipse(x, y + 4, 40, 14).fill(0x853d32);
  g.ellipse(x - 5, y + 1, 31, 12)
    .circle(x + 24, y + 6, 8)
    .circle(x + 36, y, 3)
    .fill(0xffb232);
  g.poly([
    x - 18,
    y - 6,
    x + 2,
    y - 14,
    x + 19,
    y - 6,
    x + 19,
    y + 4,
    x - 2,
    y + 11,
    x - 18,
    y + 3,
  ]).fill(0xf2872b);
  g.poly([x - 18, y - 6, x + 2, y - 14, x + 19, y - 6, x - 2, y + 2]).fill(
    0xfff185,
  );
  g.poly([x - 18, y - 6, x - 2, y + 2, x - 2, y + 11, x - 18, y + 3]).fill(
    0xffc841,
  );
  if (i % 2) g.star(x + 19, y - 8, 4, 8, 2).fill(0xfff9bf);
}

const pancakes: RoadPrint = (g, roll) => {
  lay(g, roll, {
    grain: 'crumb',
    ink: 0x89422a,
    floor: 0xffcf67,
    light: 0xffed9d,
    edge: 0xd9853a,
    field: 0xbe602c,
  });
  sheen(g, roll, 0xc66b1c, 0xfff9c2);
  g.rect(0, 47, 1024, 4).fill(0x924c30);
  g.rect(0, 51, 1024, 4).fill(0xffbe50);
  for (let x = 44; x < 1024; x += 128) {
    const h = 16 + roll() * 26;
    g.ellipse(x + 9, 34, 42, 8)
      .roundRect(x - 13, 33, 19, h, 9)
      .roundRect(x + 8, 35, 13, h * 0.66, 6)
      .roundRect(x + 28, 34, 11, 12, 5)
      .fill(0x813328);
    g.ellipse(x + 7, 31, 40, 7)
      .roundRect(x - 13, 29, 15, h, 7)
      .roundRect(x + 8, 33, 10, h * 0.64, 5)
      .fill(0xc9581f);
    g.ellipse(x - 2, 29, 16, 2)
      .roundRect(x - 11, 37, 4, h * 0.45, 2)
      .fill(0xffaf2b);
  }
  alongVerge(roll, (x, y, i) => butter(g, x, y, i));
};

/** The egg factory runs on belts, pre-owned souls, clean socks and maple. */
export const hatcheryTracks = {
  29: belt,
  30: souls,
  31: washhouse,
  32: pancakes,
};
