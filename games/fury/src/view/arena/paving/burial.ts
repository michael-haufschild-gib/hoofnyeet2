import type { Graphics } from 'pixi.js';
import { alongVerge, lay, nick, sheen, slabs, type RoadPrint } from './ink';

function ash(g: Graphics, x: number, y: number, i: number) {
  g.ellipse(x, y + 7, 40, 12).fill(0x6b683c);
  g.ellipse(x - 6, y + 1, 30, 11)
    .circle(x + 14, y, 12)
    .fill(0x6c5760);
  g.ellipse(x - 4, y - 4, 23, 9)
    .circle(x + 12, y - 2, 9)
    .fill(0xa89686);
  if (i % 3) {
    g.moveTo(x - 15, y + 1)
      .lineTo(x + 15, y - 13)
      .stroke({ color: 0xffe0b3, width: 9 });
    g.circle(x - 17, y - 2, 6)
      .circle(x - 14, y + 6, 6)
      .circle(x + 14, y - 17, 6)
      .circle(x + 17, y - 9, 6)
      .fill(0xffe0b3);
    g.ellipse(x - 17, y - 3, 4, 2)
      .ellipse(x + 16, y - 15, 3, 2)
      .fill(0xfff2d1);
  } else {
    g.roundRect(x - 12, y - 19, 24, 19, 7).fill(0x453441);
    g.circle(x + 5, y - 12, 4)
      .circle(x - 5, y - 12, 4)
      .fill(0xe47033);
  }
  g.ellipse(x - 19, y + 9, 8, 3)
    .ellipse(x + 19, y + 2, 6, 4)
    .fill(0x493942);
}

const cremation: RoadPrint = (g, roll) => {
  lay(g, roll, {
    grain: 'meadow',
    ink: 0x392833,
    floor: 0xcddb66,
    light: 0xe8e293,
    edge: 0xde5032,
    field: 0x93a342,
  });
  sheen(g, roll, 0x677b37, 0xfff4a3);
  nick(g, roll, 36, 0x84a332);
  for (let x = 16; x < 1024; x += 32) {
    const h = 4 + roll() * 12;
    g.poly([x - 9, 58, x - 4, 57 - h, x, 54, x + 9, 47, x + 8, 58]).fill(
      0xffb03d,
    );
    g.poly([x - 15, 38, x - 8, 38, x - 4, 59, x - 11, 59]).fill(0x412c34);
  }
  for (let x = 32; x < 1024; x += 64) {
    g.poly([
      x - 24,
      36,
      x - 10,
      29,
      x - 4,
      34,
      x + 4,
      30,
      x + 24,
      37,
      x + 8,
      41,
    ]).fill(0x729332);
  }
  alongVerge(roll, (x, y, i) => ash(g, x, y, i));
};

function feather(g: Graphics, x: number, y: number, i: number) {
  const d = i % 2 === 0 ? 1 : -1;
  g.ellipse(x, y + 7, 36, 7).fill(0x6c3055);
  g.moveTo(x - 17 * d, y + 5)
    .quadraticCurveTo(x - 20 * d, y - 16, x + 34 * d, y - 18)
    .quadraticCurveTo(x + 36 * d, y - 7, x + 24 * d, y - 4)
    .lineTo(x + 15 * d, y - 5)
    .lineTo(x + 18 * d, y - 2)
    .quadraticCurveTo(x + 3 * d, y + 13, x - 17 * d, y + 5)
    .fill(i % 3 ? 0xf88789 : 0xffd282);
  g.moveTo(x - 30 * d, y + 12)
    .lineTo(x + 20 * d, y - 12)
    .stroke({ color: 0xffdfbc, width: 3, cap: 'round' });
  g.star(x - 28 * d, y - 8, 4, 7, 3).fill(0xffe8ad);
}

const aria: RoadPrint = (g, roll) => {
  lay(g, roll, {
    grain: 'ice',
    ink: 0x4d2348,
    floor: 0xd493b7,
    light: 0xffcb93,
    edge: 0xb43562,
    field: 0x954064,
  });
  sheen(g, roll, 0x8b4d85, 0xffe9aa);
  slabs(g, 0xae6088, 0xf5bfd4);
  for (let x = 32; x < 1024; x += 64) {
    g.poly([x - 24, 19, x, 13, x + 24, 19, x, 25]).fill(0xe7a7ad);
    g.rect(x - 3, 40, 6, 22).fill(0xe89142);
  }
  for (let x = 64; x < 1024; x += 128) {
    g.moveTo(x - 62, 44)
      .quadraticCurveTo(x, 109, x + 62, 44)
      .quadraticCurveTo(x, 70, x - 62, 44)
      .fill(0x7c1d4a);
    g.moveTo(x - 57, 45)
      .quadraticCurveTo(x, 83, x + 57, 45)
      .stroke({ color: 0xf18c55, width: 4 });
    g.moveTo(x - 54, 51)
      .quadraticCurveTo(x, 96, x + 54, 51)
      .stroke({ color: 0xffc855, width: 3 });
    g.poly([x - 13, 65, x, 49, x + 13, 65, x, 81]).fill(0xffce5d);
    g.circle(x, 65, 6).fill(0xc04358);
    g.circle(x - 2, 63, 2).fill(0xffebe6);
  }
  alongVerge(roll, (x, y, i) => feather(g, x, y, i));
};

function niche(g: Graphics, x: number, y: number, i: number) {
  g.roundRect(x - 34, y - 29, 68, 54, 22).fill(0xefb595);
  g.roundRect(x - 28, y - 23, 56, 46, 18).fill(0x82415a);
  g.ellipse(x, y + 2, 16, 20).fill(0xf4c69a);
  g.ellipse(x - 3, y - 2, 13, 16).fill(0xffe7c2);
  if (i % 3) {
    g.ellipse(x - 6, y - 2, 4, 5)
      .ellipse(x + 6, y - 2, 4, 5)
      .fill(0x643449);
    g.poly([x - 5, y + 4, x + 5, y + 4, x, y + 10]).fill(0xe8893d);
  } else {
    g.poly([
      x - 15,
      y,
      x - 5,
      y + 3,
      x - 7,
      y - 5,
      x + 8,
      y,
      x + 15,
      y - 6,
      x + 16,
      y + 1,
      x,
      y + 9,
    ]).fill(0x8d4b56);
  }
  g.rect(x - 38, y + 17, 76, 6).fill(0xffc39d);
  g.rect(x - 40, y + 23, 80, 4).fill(0x8c4a5b);
}

const crypt: RoadPrint = (g, roll) => {
  lay(g, roll, {
    grain: 'crumb',
    ink: 0x794456,
    floor: 0xe8b09e,
    light: 0xffdfb7,
    edge: 0xc9866d,
    field: 0xb66f76,
  });
  slabs(g, 0xba806f, 0xfbd4bb, 128);
  sheen(g, roll, 0x8e5359, 0xfff3e2);
  for (let x = 32; x < 1024; x += 64) {
    g.roundRect(x - 24, 40, 48, 13, 6).fill(0xe5ac84);
    g.poly([x - 11, 50, x, 42, x + 11, 50, x, 58]).fill(0x9c5955);
    g.circle(x, 50, 4).fill(0xffce98);
  }
  for (let row = 0; row < 3; row++) {
    const y = 104 + row * 100;
    g.rect(0, y + 28, 1024, 6).fill(0x934453);
    g.rect(0, y + 33, 1024, 5).fill(0xe69c85);
    for (let j = 0; j < 5; j++) {
      const x = 100 + j * 205 + (row % 2 ? 41 : -27);
      g.rect(x - 52, y - 27, 9, 55)
        .rect(x + 44, y - 27, 9, 55)
        .fill(0xc78376);
      niche(g, x, y, row * 5 + j);
    }
  }
};

function bell(g: Graphics, x: number, y: number, i: number) {
  g.ellipse(x, y + 12, 42, 9).fill(0x706ead);
  g.circle(x, y - 14, 9).fill(0xa86843);
  g.circle(x, y - 14, 5).fill(0x8e90ce);
  g.roundRect(x - 16, y - 12, 32, 27, 14).fill(0xbc743f);
  g.roundRect(x - 15, y - 12, 23, 25, 11).fill(0xfbb546);
  g.roundRect(x - 22, y + 4, 44, 10, 5).fill(0xe9923b);
  g.rect(x - 18, y + 6, 36, 3).fill(0xffdd79);
  g.ellipse(x - 9, y - 4, 3, 5).fill(0xffeeaa);
  if (i % 2)
    g.poly([
      x - 5,
      y + 14,
      x,
      y + 2,
      x - 3,
      y - 1,
      x + 5,
      y - 7,
      x + 3,
      y,
      x + 7,
      y + 4,
      x + 3,
      y + 14,
    ]).fill(0x583452);
  g.ellipse(x - 20, y + 13, 18, 5)
    .ellipse(x + 12, y + 15, 19, 4)
    .fill(0xe4e7ff);
}

const wake: RoadPrint = (g, roll) => {
  lay(g, roll, {
    grain: 'ice',
    ink: 0x58477f,
    floor: 0xcdccf7,
    light: 0xfff9ff,
    edge: 0x918ed4,
    field: 0xafaee6,
  });
  sheen(g, roll, 0x5753a9, 0xfffcff);
  for (let x = 32; x < 1024; x += 64) {
    const len = 12 + roll() * 21;
    g.poly([x - 15, 44, x - 1, 43, x + 3, 40 + len]).fill(0x7977b4);
    g.poly([x - 18, 40, x - 3, 40, x, 38 + len]).fill(0xd3ecff);
    g.roundRect(x - 28, 32, 51, 15, 8).fill(0xfff8f9);
    g.ellipse(x + 17, 36, 10, 7).fill(0xfffcff);
    g.star(x + 12, 21, 4, 7, 2).fill(0xffffff);
  }
  alongVerge(roll, (x, y, i) => bell(g, x, y, i));
};

/** Ashes at the grill, a gilded eulogy, family crypts and broken ice bells. */
export const burialTracks = { 21: cremation, 22: aria, 23: crypt, 24: wake };
