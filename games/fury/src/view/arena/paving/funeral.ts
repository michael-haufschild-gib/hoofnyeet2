import type { Graphics } from 'pixi.js';
import { alongVerge, lay, nick, sheen, slabs, type RoadPrint } from './ink';

function ribbon(g: Graphics, x: number, y: number) {
  const black = 0x2a2133;
  g.poly([
    x - 6,
    y,
    x - 18,
    y + 19,
    x - 10,
    y + 17,
    x - 7,
    y + 23,
    x + 1,
    y,
  ]).fill(black);
  g.poly([
    x + 6,
    y,
    x + 18,
    y + 19,
    x + 10,
    y + 17,
    x + 7,
    y + 23,
    x - 1,
    y,
  ]).fill(black);
  g.roundRect(x - 19, y - 8, 14, 15, 4)
    .roundRect(x + 5, y - 8, 14, 15, 4)
    .fill(black);
  g.poly([x - 13, y - 5, x - 2, y, x - 15, y])
    .poly([x + 14, y - 5, x + 2, y, x + 15, y])
    .fill(0x655379);
  g.circle(x, y, 7)
    .fill(0xc38435)
    .circle(x - 1, y - 1, 5)
    .fill(0xffdf7c);
}

const hearse: RoadPrint = (g, roll) => {
  lay(g, roll, {
    grain: 'meadow',
    ink: 0x322537,
    floor: 0xd5de71,
    light: 0xe7f68a,
    edge: 0x685471,
    field: 0x81bc43,
  });
  g.rect(0, 12, 1024, 6).rect(0, 28, 1024, 5).fill(0xeab754);
  sheen(g, roll, 0xb48a3d, 0xffebad);
  nick(g, roll, 38, 0xabd336);
  for (let x = 64; x < 1024; x += 128) {
    g.moveTo(x - 60, 48)
      .quadraticCurveTo(x, 112, x + 60, 48)
      .quadraticCurveTo(x, 74, x - 60, 48)
      .fill(0x312338);
    g.moveTo(x - 53, 54)
      .quadraticCurveTo(x, 90, x + 53, 54)
      .stroke({ color: 0xe6ae4e, width: 3 });
    ribbon(g, x, 65);
  }
  alongVerge(roll, (x, y, i) => {
    g.ellipse(x, y + 6, 39, 8).fill(0x609235);
    g.ellipse(x, y + 3, 27, 8)
      .ellipse(x - 12, y - 1, 16, 8)
      .ellipse(x + 7, y - 2, 17, 7)
      .fill(0xfffbd4);
    g.ellipse(x, y - 3, 14, 10).fill(0xf19321);
    g.ellipse(x - 3, y - 6, 8, 4).fill(0xffcf3b);
    if (i % 3 === 1) ribbon(g, x, y - 5);
    else {
      g.circle(x - 6, y - 2, 5)
        .circle(x + 6, y - 2, 5)
        .fill(0xb96529);
      g.circle(x - 7, y - 4, 4)
        .circle(x + 5, y - 4, 4)
        .fill(0xffec85);
    }
  });
};

function tooth(g: Graphics, x: number, y: number, gold: boolean) {
  g.ellipse(x + 1, y + 7, 31, 10).fill(0xc46166);
  g.roundRect(x - 17, y - 3, 13, 21, 6)
    .roundRect(x + 4, y - 3, 13, 21, 6)
    .fill(gold ? 0xe99544 : 0xf6bfaf);
  g.roundRect(x - 21, y - 14, 42, 20, 10).fill(gold ? 0xffc550 : 0xffefd5);
  g.ellipse(x - 6, y - 9, 10, 3).fill(0xfffcf1);
  g.circle(x - 5, y - 3, 2.4)
    .circle(x + 6, y - 3, 2.4)
    .fill(0x8f4a59);
  g.star(x + 21, y - 14, 4, 8, 2).fill(0xffedb0);
}

const chapel: RoadPrint = (g, roll) => {
  lay(g, roll, {
    grain: 'crumb',
    ink: 0x923958,
    floor: 0xffb798,
    light: 0xffefd7,
    edge: 0xc65069,
    field: 0xf78883,
  });
  sheen(g, roll, 0xe36868, 0xfff2dd);
  for (let x = 32; x < 1024; x += 64) {
    const len = x === 352 || x === 864 ? 7 : 17 + roll() * 9;
    g.roundRect(x - 30, 39, 60, len + 4, 8).fill(0x953959);
    g.roundRect(x - 29, 36, 58, len + 4, 8).fill(0xffd9c4);
    g.roundRect(x - 27, 35, 52, len, 8).fill(0xfff4e2);
    g.ellipse(x - 10, 42, 11, 3).fill(0xffffff);
    g.circle(x, 32, 3.8).fill(x % 128 === 32 ? 0xe85683 : 0x83d9c3);
  }
  g.rect(0, 34, 1024, 5).fill(0xffdfcc);
  for (let x = 9; x < 1024; x += 16) g.circle(x, 35, 4.5);
  g.fill(0xfffaf0);
  alongVerge(roll, (x, y, i) => tooth(g, x, y, i % 3 === 1));
};

function raft(g: Graphics, x: number, y: number) {
  g.ellipse(x + 3, y + 8, 42, 12).fill(0x2d2b4b);
  g.poly([
    x - 35,
    y,
    x - 18,
    y - 14,
    x + 26,
    y - 8,
    x + 34,
    y + 1,
    x + 27,
    y + 11,
    x - 18,
    y + 14,
  ]).fill(0xfcaf58);
  g.poly([
    x - 31,
    y,
    x - 18,
    y - 10,
    x + 25,
    y - 6,
    x + 30,
    y,
    x + 24,
    y + 7,
    x - 18,
    y + 10,
  ]).fill(0x5d2b3f);
  g.rect(x - 22, y - 1, 26, 3)
    .rect(x - 15, y - 6, 3, 13)
    .fill(0xfcc166);
  g.ellipse(x + 16, y - 1, 10, 7).fill(0xfff2c9);
  g.circle(x + 18, y - 1, 5).fill(0xf79320);
  g.ellipse(x - 29, y + 13, 17, 2)
    .ellipse(x + 22, y + 16, 13, 2)
    .fill(0x5dd3c6);
}

const boardwalk: RoadPrint = (g, roll) => {
  lay(g, roll, {
    grain: 'water',
    ink: 0x482439,
    floor: 0xf79569,
    light: 0xffc87c,
    edge: 0x8c3845,
    field: 0x24607b,
  });
  sheen(g, roll, 0xb0473d, 0xffe4a7);
  slabs(g, 0xb54e41, 0xffbf81, 64);
  for (let x = 32; x < 1024; x += 64) {
    g.circle(x - 12, 9, 2)
      .circle(x + 16, 30, 2)
      .fill(0x9c4644);
    g.rect(x + 4, 42, 4, 16).fill(0x522837);
  }
  for (let x = 64; x < 1024; x += 128) {
    g.roundRect(x - 25, 46, 50, 21, 8).fill(0x482439);
    g.roundRect(x - 22, 44, 44, 20, 7).fill(0xdd7936);
    g.roundRect(x - 15, 44, 30, 13, 3).fill(0x68273a);
    g.circle(x - 20, 44, 7)
      .circle(x + 20, 44, 7)
      .fill(0xffbd5b);
    g.rect(x - 14, 57, 28, 3).fill(0xffdc85);
  }
  alongVerge(roll, (x, y) => raft(g, x, y));
};

function toeTag(g: Graphics, x: number, y: number, i: number) {
  g.ellipse(x, y + 10, 41, 10).fill(0x2989a6);
  const line = i % 2 ? 13 : -10;
  g.moveTo(x - 43, y + 4)
    .quadraticCurveTo(x - 33, y - 35, x - 14, y)
    .stroke({ color: 0x604649, width: 3 });
  g.poly([
    x - 21,
    y,
    x - 8,
    y - 14,
    x + 29,
    y - 14 + line,
    x + 29,
    y + 11 + line,
    x - 8,
    y + 11,
  ]).fill(0xffaa3c);
  g.circle(x - 10, y, 4).fill(0x904c43);
  g.moveTo(x, y - 6)
    .lineTo(x + 23, y - 6 + line)
    .moveTo(x, y)
    .lineTo(x + 17, y + line)
    .stroke({ color: 0xac5542, width: 3 });
  g.star(x + 30, y - 12 + line, 4, 8, 2).fill(0xe4fff8);
}

const alps: RoadPrint = (g, roll) => {
  lay(g, roll, {
    grain: 'ice',
    ink: 0x1a4564,
    floor: 0x9ce9e4,
    light: 0xd8fff2,
    edge: 0x3f8ba9,
    field: 0x50b4c8,
  });
  sheen(g, roll, 0x2876a0, 0xfffefa);
  for (let x = 64; x < 1024; x += 128) {
    g.poly([x - 52, 5, x - 17, 5, x + 9, 32, x - 21, 32])
      .poly([x - 7, 5, x + 6, 5, x + 28, 32, x + 19, 32])
      .fill({ color: 0xf7fdff, alpha: 0.5 });
    g.roundRect(x - 29, 43, 58, 13, 3).fill(0x153657);
    g.roundRect(x - 21, 44, 42, 5, 2).fill(0xb1dfef);
    for (let i = 0; i < 3; i++) {
      const u = x + 32 + i * 10;
      g.poly([u - 5, 36, u + 7, 36, u + 2, 57 + 22 * roll()]);
    }
    g.fill(0xaff5ee);
    g.rect(x - 57, 43, 7, 14).fill(0xff9449);
  }
  alongVerge(roll, (x, y, i) => toeTag(g, x, y, i));
};

/** The hearse procession from the green to the Alpine morgue. */
export const funeralTracks = {
  13: hearse,
  14: chapel,
  15: boardwalk,
  16: alps,
};
