import type { Graphics } from 'pixi.js';
import { alongVerge, lay, nick, sheen, slabs, type RoadPrint } from './ink';

function nest(g: Graphics, x: number, y: number, i: number) {
  g.ellipse(x + 2, y + 8, 44, 8).fill(0x487735);
  g.ellipse(x, y + 5, 37, 11).fill(0xd5993b);
  g.ellipse(x, y, 31, 9).fill(0x995735);
  if (i % 3) {
    g.ellipse(x, y - 8, 13, 17).fill(0xffda96);
    g.ellipse(x - 2, y - 10, 11, 14).fill(0xfff9c7);
    g.poly([
      x - 12,
      y - 9,
      x - 5,
      y - 6,
      x,
      y - 14,
      x + 4,
      y - 9,
      x + 13,
      y - 12,
      x + 1,
      y - 3,
      x - 3,
      y - 8,
      x - 6,
      y - 4,
    ]).fill(0xa6623d);
  } else {
    g.ellipse(x - 10, y - 8, 12, 12)
      .ellipse(x + 10, y - 8, 12, 12)
      .fill(0xffc63a);
    g.ellipse(x, y - 3, 8, 5).fill(0xffe082);
    g.ellipse(x, y + 1, 24, 6).fill(0xffba3b);
  }
  g.moveTo(x - 35, y - 2)
    .lineTo(x + 4, y + 10)
    .moveTo(x + 31, y - 3)
    .lineTo(x - 8, y + 10)
    .stroke({ color: 0xf5bd3f, width: 5, cap: 'round' });
  g.moveTo(x - 29, y + 11)
    .lineTo(x + 20, y + 8)
    .stroke({ color: 0xffda71, width: 3 });
}

const coop: RoadPrint = (g, roll) => {
  lay(g, roll, {
    grain: 'meadow',
    ink: 0x40732d,
    floor: 0xdae955,
    light: 0xd8f971,
    edge: 0x8fc838,
    field: 0x6aaf36,
  });
  sheen(g, roll, 0x9bba31, 0xfffa92);
  for (let x = 32; x < 1024; x += 64) {
    const right = x % 128 === 32;
    const y = right ? 16 : 23,
      tilt = right ? -4 : 4;
    g.moveTo(x - 5, y)
      .lineTo(x + 15, y + tilt)
      .moveTo(x - 5, y)
      .lineTo(x + 7, y - 6 + tilt * 0.5)
      .moveTo(x - 5, y)
      .lineTo(x + 7, y + 6 + tilt * 0.5)
      .stroke({ color: 0xa6c536, width: 3, cap: 'round' });
    g.ellipse(x - 5, y, 5, 4).fill(0xa6c536);
    const h = 6 + roll() * 9;
    g.poly([
      x - 21,
      54,
      x - 26,
      35,
      x - 12,
      43,
      x - 10,
      35 - h,
      x,
      43,
      x + 15,
      32,
      x + 10,
      48,
      x + 23,
      41,
      x + 15,
      55,
    ]).fill(0x508a31);
    g.poly([
      x - 15,
      55,
      x - 22,
      41,
      x - 6,
      48,
      x - 8,
      39 - h,
      x + 1,
      49,
      x + 11,
      43,
      x + 6,
      55,
    ]).fill(0xc4de3a);
  }
  nick(g, roll, 58, 0x7eb538);
  alongVerge(roll, (x, y, i) => nest(g, x, y, i));
};

function boat(g: Graphics, x: number, y: number, i: number) {
  const d = i % 2 ? 1 : -1;
  g.ellipse(x, y + 8, 40, 11).fill(0x42bcb0);
  g.ellipse(x - 18, y + 13, 22, 3)
    .ellipse(x + 29, y + 13, 15, 3)
    .fill(0xffead1);
  g.ellipse(x + 2, y - 2, 20, 9).fill(0x9d4855);
  g.moveTo(x - 23, y - 6)
    .lineTo(x - 9, y)
    .lineTo(x - 3, y - 6)
    .lineTo(x + 7, y)
    .lineTo(x + 23, y - 8)
    .quadraticCurveTo(x + 19, y + 17, x, y + 13)
    .quadraticCurveTo(x - 20, y + 15, x - 23, y - 6)
    .fill(0xfff3cc);
  g.moveTo(x, y - 21)
    .lineTo(x, y - 1)
    .stroke({ color: 0x9c4961, width: 3 });
  g.poly([x, y - 24, x + d * 20, y - 19, x, y - 13]).fill(0xdf4363);
  g.ellipse(x + 19, y + 2, 4, 5).fill(0xffc783);
}

const sugar: RoadPrint = (g, roll) => {
  lay(g, roll, {
    grain: 'water',
    ink: 0x953d48,
    floor: 0xffba76,
    light: 0xffecbc,
    edge: 0xe07e4f,
    field: 0xe99168,
  });
  sheen(g, roll, 0xe67a52, 0xfff2c3);
  for (let x = 16; x < 1024; x += 32) {
    g.poly([x - 15, 57, x, 42, x + 9, 42, x - 6, 57]);
  }
  g.fill(0xffbc72);
  for (let x = 64; x < 1024; x += 128) {
    const w = 14 + roll() * 13;
    g.moveTo(x - w - 9, 70)
      .quadraticCurveTo(x - w + 6, 54, x - w, 32)
      .quadraticCurveTo(x, 20, x + w, 32)
      .quadraticCurveTo(x + w - 4, 57, x + w + 13, 73)
      .fill(0x288b96);
    g.moveTo(x - w - 7, 70)
      .quadraticCurveTo(x - w + 5, 46, x - w - 3, 32)
      .quadraticCurveTo(x, 23, x + w - 3, 32)
      .quadraticCurveTo(x + w - 7, 54, x + w + 4, 70)
      .fill(0x40ccc3);
    g.moveTo(x - w + 6, 33)
      .quadraticCurveTo(x - w + 11, 51, x - w + 4, 62)
      .stroke({ color: 0xb8f9de, width: 5, cap: 'round' });
    g.ellipse(x - 7, 30, w * 0.8, 2.5).fill(0xfff7cc);
    g.ellipse(x - 13, 69, 29, 6)
      .ellipse(x + 12, 70, 24, 8)
      .circle(x + 37, 65, 5)
      .fill(0x61d6c2);
    g.circle(x - 19, 67, 4)
      .circle(x + 14, 67, 5)
      .circle(x + 24, 61, 3)
      .fill(0xfffadc);
  }
  alongVerge(roll, (x, y, i) => boat(g, x, y, i));
};

function claw(g: Graphics, x: number, i: number) {
  const y = 68 + (i % 3) * 11;
  g.ellipse(x, y + 43, 32, 6).fill(0x24657d);
  g.rect(x - 4, 48, 8, y - 44).fill(0x334966);
  g.rect(x - 2, 49, 3, y - 46).fill(0xb5e2ec);
  if (i % 3 !== 2) {
    g.ellipse(x, y + 20, 15, 18).fill(0xffac59);
    g.ellipse(x - 2, y + 16, 12, 14).fill(0xffeaa5);
    g.circle(x - 5, y + 12, 4).fill(0xfffceb);
  }
  const grip = i % 3 === 2 ? 16 : 0;
  for (const sign of [-1, 1]) {
    g.moveTo(x, y)
      .lineTo(x + sign * (24 + grip), y + 13)
      .lineTo(x + sign * (12 + grip), y + 30)
      .stroke({ color: 0x223453, width: 11, join: 'round' });
    g.moveTo(x, y - 2)
      .lineTo(x + sign * (24 + grip), y + 11)
      .lineTo(x + sign * (12 + grip), y + 28)
      .stroke({ color: 0x9ed8db, width: 6, join: 'round' });
  }
  g.circle(x, y, 10).fill(0x692333);
  g.circle(x - 1, y - 1, 7).fill(0xf1473e);
  g.circle(x - 3, y - 4, 3).fill(0xffc367);
}

const arcade: RoadPrint = (g, roll) => {
  lay(g, roll, {
    grain: 'ice',
    ink: 0x502337,
    floor: 0xf57d73,
    light: 0xffc469,
    edge: 0xb53746,
    field: 0x328692,
  });
  slabs(g, 0xbc4c4d, 0xffb295);
  sheen(g, roll, 0xc13e46, 0xffffbd);
  g.rect(0, 43, 1024, 5).fill(0xf04a45);
  g.rect(0, 139, 1024, 4)
    .rect(0, 235, 1024, 4)
    .rect(0, 328, 1024, 4)
    .fill(0x296278);
  for (let x = 64; x < 1024; x += 128) {
    claw(g, x, Math.floor(x / 128));
    g.roundRect(x - 27, 41, 54, 14, 5).fill(0xc66a2c);
    g.rect(x - 20, 41, 40, 6).fill(0xffcc60);
    g.circle(x - 38, 49, 4)
      .circle(x + 38, 49, 4)
      .fill(0xffe68c);
    g.poly([x + 4, 154, x + 39, 154, x - 14, 221, x - 49, 221]).fill({
      color: 0xaffcdd,
      alpha: 0.19,
    });
    g.ellipse(x, 302, 19, 24).fill(0xe47645);
    g.ellipse(x - 3, 298, 16, 20).fill(0xffd67d);
    g.ellipse(x - 8, 291, 6, 7).fill(0xfff0a4);
  }
};

function letter(g: Graphics, x: number, y: number, i: number) {
  const d = i % 2 ? 1 : -1;
  g.ellipse(x, y + 14, 42, 7).fill(0x5a9273);
  g.moveTo(x - 27 * d, y)
    .quadraticCurveTo(x - 46 * d, y - 3, x - 45 * d, y - 19)
    .lineTo(x - 27 * d, y - 11)
    .fill(0xe9ffff);
  g.roundRect(x - 31, y - 13, 62, 32, 3).fill(0x966043);
  g.roundRect(x - 30, y - 14, 60, 29, 3).fill(0xffe4ac);
  g.poly([x - 30, y - 14, x + 30, y - 14, x, y + 7]).fill(0xde9561);
  g.poly([x - 30, y - 14, x + 30, y - 14, x, y + 3]).fill(0xfff0ce);
  g.circle(x, y + 3, 9).fill(0xcf3d37);
  g.moveTo(x, y + 7)
    .lineTo(x, y - 2)
    .moveTo(x - 4, y)
    .lineTo(x, y + 3)
    .lineTo(x + 4, y)
    .stroke({ color: 0x942543, width: 2 });
}

const post: RoadPrint = (g, roll) => {
  lay(g, roll, {
    grain: 'meadow',
    ink: 0x5e4841,
    floor: 0xd7e885,
    light: 0xfff4bf,
    edge: 0xffedb2,
    field: 0x89ba6c,
  });
  sheen(g, roll, 0x49897d, 0xedffc6);
  for (let x = 16; x < 1024; x += 32) {
    g.poly([x - 15, 58, x - 4, 42, x + 14, 42, x + 3, 58]).fill(
      x % 64 === 16 ? 0xca4242 : 0x2a698a,
    );
  }
  nick(g, roll, 29, 0xcfe080);
  alongVerge(roll, (x, y, i) => letter(g, x, y, i));
};

/** The barn walks, its eggs get shells, win prizes and go by airmail. */
export const layingTracks = { 25: coop, 26: sugar, 27: arcade, 28: post };
