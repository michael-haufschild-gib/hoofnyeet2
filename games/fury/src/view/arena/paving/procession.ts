import type { Graphics } from 'pixi.js';
import { alongVerge, lay, nick, sheen, type RoadPrint } from './ink';

function orbit(g: Graphics, x: number, y: number, i: number) {
  g.ellipse(x, y + 2, 43, 13).fill(0xf2be4f);
  g.ellipse(x, y, 40, 12).fill(0x181d57);
  g.circle(x, y - 4, 13).fill(0xe98f29);
  g.circle(x - 3, y - 7, 10).fill(0xffcf41);
  g.circle(x - 7, y - 10, 4).fill(0xfff4aa);
  g.moveTo(x - 26, y - 10)
    .quadraticCurveTo(x - 33, y + 15, x + 30, y + 2)
    .stroke({ color: 0x8baffd, width: 3 });
  const dx = i % 2 ? -25 : 24;
  g.star(x + dx, y - 6, 4, 7, 2)
    .circle(x - dx, y + 2, 2)
    .fill(0xffefbc);
}

const nebula: RoadPrint = (g, roll) => {
  lay(g, roll, {
    grain: 'crumb',
    ink: 0x361f55,
    floor: 0xffcf47,
    light: 0xffef8a,
    edge: 0x2f3678,
    field: 0xd78a32,
  });
  sheen(g, roll, 0xb5661c, 0xfffbea);
  for (let x = 32; x < 1024; x += 64) {
    const w = 7 + roll() * 19;
    const y = x % 128 === 32 ? 16 : 26;
    g.ellipse(x, y + 2, w, w * 0.33).fill(0xffe976);
    g.ellipse(x, y, w, w * 0.33).fill(0xe69a2e);
    g.poly([
      x - 27,
      39,
      x - 11,
      41,
      x,
      56,
      x + 15,
      40,
      x + 28,
      39,
      x + 2,
      68,
    ]).fill(0x281e4c);
    g.poly([
      x - 27,
      36,
      x - 9,
      39,
      x,
      51,
      x + 12,
      38,
      x + 28,
      36,
      x + 1,
      62,
    ]).fill(0xf6a337);
    g.star(x, 43, 4, 7, 3).fill(0xffed91);
  }
  alongVerge(roll, (x, y, i) => orbit(g, x, y, i));
};

function lifebelt(g: Graphics, x: number, y: number, i: number) {
  g.ellipse(x, y + 5, 37, 15).fill(0x367d97);
  g.ellipse(x, y, 30, 15).fill(0xdf4d62);
  g.ellipse(x - 21, y - 2, 5, 9)
    .ellipse(x + 21, y - 2, 5, 9)
    .fill(0xffeab5);
  g.ellipse(x, y - 1, 17, 8).fill(0x225077);
  if (i % 3) {
    g.roundRect(x - 12, y - 14, 24, 17, 8)
      .rect(x - 7, y, 14, 6)
      .fill(0xffefd0);
    g.circle(x - 5, y - 6, 3.5)
      .circle(x + 5, y - 6, 3.5)
      .fill(0x623e49);
    g.rect(x - 4, y + 2, 2, 4)
      .rect(x + 1, y + 2, 2, 4)
      .fill(0xb57868);
  }
  g.ellipse(x - 25, y + 13, 18, 2)
    .ellipse(x + 10, y + 17, 14, 2)
    .fill(0xc2fff4);
}

const flume: RoadPrint = (g, roll) => {
  lay(g, roll, {
    grain: 'water',
    ink: 0x614057,
    floor: 0xb1efe0,
    light: 0xffeedc,
    edge: 0x3695a0,
    field: 0x6dd5ce,
  });
  g.rect(0, 4, 1024, 9).fill(0xffccc1);
  sheen(g, roll, 0x53a8c0, 0xffeef0);
  for (let x = 32; x < 1024; x += 64) {
    g.moveTo(x - 20, 61)
      .bezierCurveTo(x - 26, 34, x + 27, 30, x + 23, 67)
      .stroke({ color: 0x7c5c60, width: 13 });
    g.moveTo(x - 21, 59)
      .bezierCurveTo(x - 28, 31, x + 25, 27, x + 21, 65)
      .stroke({ color: 0xf5bf8b, width: 11 });
    g.moveTo(x - 20, 52)
      .quadraticCurveTo(x - 16, 38, x + 2, 39)
      .stroke({ color: 0xfff1cd, width: 5, cap: 'round' });
    g.circle(x + 20, 66, 7)
      .circle(x + 14, 62, 5)
      .fill(0xf5bf8b);
    g.ellipse(x + 17, 68, 14, 3).fill(0xb6f7eb);
  }
  alongVerge(roll, (x, y, i) => lifebelt(g, x, y, i));
};

function plunger(g: Graphics, x: number, y: number, i: number) {
  g.ellipse(x, y + 7, 39, 8).fill(0x337968);
  const lean = i % 2 ? 19 : -14;
  g.moveTo(x, y)
    .lineTo(x + lean, y - 25)
    .stroke({ color: 0x955131, width: 8, cap: 'round' });
  g.moveTo(x, y - 3)
    .lineTo(x + lean, y - 27)
    .stroke({ color: 0xffbd6c, width: 4, cap: 'round' });
  g.roundRect(x - 15, y - 9, 30, 19, 9)
    .roundRect(x - 23, y + 1, 46, 9, 4)
    .fill(0xc94046);
  g.ellipse(x - 6, y - 4, 6, 3).fill(0xff9680);
  g.ellipse(x - 22, y + 9, 15, 2)
    .ellipse(x + 19, y + 13, 19, 2)
    .fill(0xcaf482);
}

const cistern: RoadPrint = (g, roll) => {
  lay(g, roll, {
    grain: 'water',
    ink: 0x155267,
    floor: 0xe0ef99,
    light: 0xfff6cd,
    edge: 0xf0ebcf,
    field: 0x71b07b,
  });
  sheen(g, roll, 0x649556, 0xf2ffe8);
  g.rect(0, 55, 1024, 3).fill(0x7ec9c2);
  nick(g, roll, 65, 0x9eda81);
  for (let x = 64; x < 1024; x += 128) {
    g.roundRect(x - 39, 37, 78, 18, 8).fill(0xc67a30);
    g.roundRect(x - 34, 40, 68, 10, 4).fill(0xffda75);
    g.rect(x - 22, 40, 44, 10).fill(0x825532);
    g.rect(x - 18, 44, 36, 6).fill(0x2c5c6d);
    g.moveTo(x - 32, 51)
      .quadraticCurveTo(x, 86, x + 32, 51)
      .stroke({ color: 0x6f4c3d, width: 3 });
    for (let j = 0; j < 5; j++)
      g.circle(x - 32 + j * 16, 55 + 14 * Math.sin(j * 0.78), 4);
    g.fill(0x95623c);
    for (let j = 0; j < 5; j++)
      g.circle(x - 32 + j * 16, 53 + 14 * Math.sin(j * 0.78), 3);
    g.fill(0xffce50);
  }
  alongVerge(roll, (x, y, i) => plunger(g, x, y, i));
};

function plate(g: Graphics, x: number, y: number, i: number) {
  g.ellipse(x, y + 8, 42, 13).fill(0x713445);
  g.ellipse(x, y + 2, 38, 15).fill(0xffdbac);
  g.ellipse(x, y, 32, 12).fill(0xe59d79);
  g.ellipse(x, y, 29, 10).fill(0xffe7bf);
  if (i % 2) {
    g.roundRect(x - 16, y - 18, 32, 29, 12).fill(0x65303a);
    g.roundRect(x - 12, y - 16, 24, 24, 9).fill(0x9f473e);
    g.rect(x - 8, y - 8, 16, 3)
      .rect(x - 2, y - 13, 4, 17)
      .fill(0xfcc273);
  } else {
    g.ellipse(x - 2, y, 17, 7)
      .circle(x + 13, y + 3, 5)
      .circle(x + 23, y - 2, 2)
      .fill(0xcc3e47);
    g.ellipse(x - 10, y - 2, 5, 2).fill(0xff8865);
  }
  g.star(x - 32, y - 5, 4, 6, 2).fill(0xffffd8);
}

const diner: RoadPrint = (g, roll) => {
  lay(g, roll, {
    grain: 'ice',
    ink: 0x532538,
    floor: 0xffc076,
    light: 0xffe4b8,
    edge: 0x3a7283,
    field: 0xbe634e,
  });
  for (let x = 0; x < 1024; x += 128) {
    g.rect(x + 1, 4, 62, 15).rect(x + 65, 19, 62, 16);
  }
  g.fill(0xee8f55);
  sheen(g, roll, 0xb25b3c, 0xffecba);
  g.rect(0, 43, 1024, 7).fill(0x9de2ce);
  g.rect(0, 44, 1024, 3).fill(0xf4ffd7);
  for (let x = 64; x < 1024; x += 128) {
    g.roundRect(x - 9, 37, 18, 22, 5).fill(0x195269);
    g.roundRect(x - 7, 38, 14, 13, 4).fill(0xe3664d);
    g.circle(x, 43, 3).fill(0xffc972);
  }
  alongVerge(roll, (x, y, i) => plate(g, x, y, i));
};

/** From the wake in orbit to the last diner serving the deceased. */
export const processionTracks = {
  17: nebula,
  18: flume,
  19: cistern,
  20: diner,
};
