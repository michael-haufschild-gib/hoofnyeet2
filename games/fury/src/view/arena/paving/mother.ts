import type { Graphics } from 'pixi.js';
import { alongVerge, lay, nick, sheen, slabs, type RoadPrint } from './ink';

function fossil(g: Graphics, x: number, y: number, i: number) {
  g.ellipse(x, y + 7, 39, 12).fill(0xa7633a);
  if (i % 2) {
    g.ellipse(x, y, 31, 16).fill(0x366f69);
    g.ellipse(x, y - 1, 24, 13).fill(0x90b780);
    g.moveTo(x, y + 9)
      .lineTo(x, y - 10)
      .moveTo(x, y + 6)
      .lineTo(x - 14, y - 6)
      .moveTo(x, y + 6)
      .lineTo(x + 14, y - 6)
      .stroke({ color: 0x624237, width: 5, cap: 'round' });
  } else {
    g.circle(x, y, 21).fill(0xd6964d);
    g.moveTo(x + 25, y + 3)
      .bezierCurveTo(x + 24, y - 21, x - 12, y - 22, x - 13, y - 3)
      .bezierCurveTo(x - 14, y + 16, x + 12, y + 14, x + 9, y)
      .quadraticCurveTo(x + 6, y - 8, x - 1, y - 3)
      .stroke({ color: 0xffcb74, width: 7, cap: 'round' });
  }
  g.ellipse(x - 26, y + 10, 12, 4)
    .ellipse(x + 22, y + 11, 15, 3)
    .fill(0xffc260);
}

const stone: RoadPrint = (g, roll) => {
  lay(g, roll, {
    grain: 'crumb',
    ink: 0x895633,
    floor: 0xffdb6b,
    light: 0xffec95,
    edge: 0x307b73,
    field: 0xd59b47,
  });
  sheen(g, roll, 0xbc6f2e, 0xfff3bb);
  g.rect(0, 44, 1024, 5).fill(0x6fbc8a);
  for (let x = 32; x < 1024; x += 64) {
    const h = 8 + roll() * 18;
    g.poly([
      x - 26,
      38,
      x - 17,
      33,
      x + 4,
      37,
      x + 24,
      33,
      x + 16,
      49,
      x + 6,
      42 + h,
      x - 17,
      51,
    ]).fill(0x915736);
    g.poly([
      x - 22,
      36,
      x - 12,
      30,
      x + 9,
      33,
      x + 22,
      30,
      x + 5,
      37 + h,
      x - 11,
      44,
    ]).fill(0xe49b46);
    g.poly([
      x - 22,
      36,
      x - 12,
      30,
      x + 10,
      33,
      x + 22,
      30,
      x + 12,
      37,
      x - 10,
      38,
    ]).fill(0xffde79);
  }
  nick(g, roll, 67, 0xb57036);
  alongVerge(roll, (x, y, i) => fossil(g, x, y, i));
};

function fork(g: Graphics, x: number, y: number, i: number) {
  const sign = i % 2 === 1 ? 1 : -1;
  g.ellipse(x, y + 8, 42, 11).fill(0x70235b);
  g.moveTo(x - 26 * sign, y - 13)
    .lineTo(x + 17 * sign, y + 7)
    .stroke({ color: 0x883f48, width: 10, cap: 'round' });
  g.moveTo(x - 27 * sign, y - 15)
    .lineTo(x + 16 * sign, y + 4)
    .stroke({ color: 0xf59d4b, width: 7, cap: 'round' });
  for (let k = -2; k <= 2; k += 2) {
    const a = x + (12 + k * 2) * sign;
    g.moveTo(a, y + 5 - k * 3).lineTo(a + 18 * sign, y + 12 - k * 3);
  }
  g.stroke({ color: 0xffdc8d, width: 4, cap: 'round' });
  g.ellipse(x + 6 * sign, y - 2, 9, 14).fill(0xffedd7);
  g.star(x - 23 * sign, y - 11, 4, 7, 2).fill(0xffffb8);
}

const recital: RoadPrint = (g, roll) => {
  lay(g, roll, {
    grain: 'ice',
    ink: 0x5f2857,
    floor: 0xe486ae,
    light: 0xffce75,
    edge: 0xcb304e,
    field: 0xab4478,
  });
  slabs(g, 0xb44d92, 0xf3a3ba, 64);
  sheen(g, roll, 0xa748a0, 0xffd2bd);
  for (let x = 64; x < 1024; x += 128) {
    g.roundRect(x - 56, 42, 112, 15, 6).fill(0x981e40);
    for (const d of [-1, 1]) {
      g.moveTo(x + d * 5, 47)
        .quadraticCurveTo(x + d * 20, 78, x + d * 42, 54)
        .quadraticCurveTo(x + d * 49, 44, x + d * 35, 49)
        .stroke({ color: 0xffbf5b, width: 5, cap: 'round' });
    }
    g.ellipse(x, 53, 15, 19).fill(0xb55532);
    g.ellipse(x - 1, 52, 12, 16).fill(0xffbd55);
    g.ellipse(x - 2, 51, 9, 13).fill(0xfff0ca);
    g.ellipse(x - 5, 46, 4, 6).fill(0xffffff);
  }
  alongVerge(roll, (x, y, i) => fork(g, x, y, i));
};

function strike(g: Graphics, x: number, y: number, i: number) {
  const k = i % 2 ? 1 : -1;
  g.ellipse(x, y + 11, 40, 12).fill(0x883656);
  const p = x + 12 * k;
  g.circle(p, y - 14, 7)
    .roundRect(p - 6, y - 14, 12, 24, 5)
    .ellipse(p, y + 3, 10, 12)
    .fill(0xffeace);
  g.rect(p - 6, y - 9, 12, 5).fill(0xe44762);
  g.circle(x - 9 * k, y + 2, 19).fill(0x67335f);
  g.circle(x - 10 * k, y - 1, 17).fill(0x974374);
  const u = x - 7 * k;
  g.circle(u, y - 9, 3)
    .circle(u + 4 * k, y - 1, 3)
    .circle(u - 4 * k, y - 2, 3)
    .fill(0x512648);
  g.ellipse(x - 19 * k, y - 7, 4, 6).fill(0xf6899a);
}

const alley: RoadPrint = (g, roll) => {
  lay(g, roll, {
    grain: 'ice',
    ink: 0x773047,
    floor: 0xffad88,
    light: 0xffdc92,
    edge: 0x336f73,
    field: 0xdb6771,
  });
  g.rect(0, 12, 1024, 9).rect(0, 28, 1024, 7).fill(0xffba96);
  sheen(g, roll, 0xcb6156, 0xffced5);
  g.rect(0, 51, 1024, 7).fill(0x5dc09f);
  for (let x = 32; x < 1024; x += 64) {
    g.poly([x - 7, 22, x, 15, x + 7, 22, x, 28]).fill(0xd67465);
    g.roundRect(x - 9, 39, 18, 21, 5).fill(0xbb643c);
    g.roundRect(x - 7, 39, 13, 18, 4).fill(0xffae4b);
    g.rect(x - 7, 41, 13, 5).fill(0xffdf88);
  }
  alongVerge(roll, (x, y, i) => strike(g, x, y, i));
};

function sunrise(g: Graphics, x: number, y: number) {
  g.ellipse(x, y + 13, 47, 10).fill(0x61598d);
  for (let j = -2; j <= 2; j++) {
    const a = x + j * 16,
      tip = y - 30 + Math.abs(j) * 6;
    g.poly([
      x - 5,
      y + 9,
      a - 7,
      tip + 5,
      a,
      tip - 3,
      a + 7,
      tip + 5,
      x + 5,
      y + 9,
    ]).fill(0xc87528);
    g.poly([x, y + 1, a - 5, tip + 4, a, tip - 3, a + 4, tip + 4]).fill(
      0xffc449,
    );
  }
  g.circle(x - 9, y + 4, 16)
    .circle(x + 9, y + 4, 16)
    .fill(0x8d4325);
  g.circle(x - 10, y + 3, 13)
    .circle(x + 10, y + 3, 13)
    .fill(0xffad30);
  g.ellipse(x - 14, y - 3, 5, 3)
    .ellipse(x + 8, y - 3, 5, 3)
    .fill(0xffef9e);
  g.moveTo(x, y + 9)
    .lineTo(x, y - 1)
    .stroke({ color: 0xb46522, width: 3, cap: 'round' });
  g.ellipse(x - 24, y + 16, 15, 4)
    .ellipse(x + 19, y + 16, 24, 6)
    .fill(0xe4e3ff);
}

const dawn: RoadPrint = (g, roll) => {
  lay(g, roll, {
    grain: 'ice',
    ink: 0x563250,
    floor: 0xe0c3d3,
    light: 0xffdd8b,
    edge: 0xb76431,
    field: 0x9a91d4,
  });
  g.rect(0, 21, 1024, 13).fill(0xfcc786);
  sheen(g, roll, 0xb66350, 0xffffdf);
  for (let x = 32; x < 1024; x += 64) {
    g.poly([x - 24, 41, x, 46, x + 24, 41, x + 17, 56, x, 69, x - 17, 56]).fill(
      0x663242,
    );
    g.poly([x - 22, 39, x, 43, x + 22, 39, x + 15, 54, x, 64, x - 15, 54]).fill(
      0xf39833,
    );
    g.poly([x - 16, 42, x, 49, x + 16, 42, x, 58]).fill(0xffdd6d);
    g.ellipse(x, 43, 8, 9).fill(0xfff9d7);
    g.ellipse(x - 23, 60, 8, 4).fill(0xffecff);
  }
  alongVerge(roll, (x, y) => sunrise(g, x, y));
};

/** Chicken tracks, the egg solo, the delivery lane and the last sunrise. */
export const motherTracks = { 33: stone, 34: recital, 35: alley, 36: dawn };
