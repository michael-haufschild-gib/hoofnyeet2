import type { Graphics } from 'pixi.js';

/** A whole strip to bake at arrival, including the verge below the controls. */
export type RoadPrint = (g: Graphics, roll: () => number) => void;

interface Paint {
  grain: keyof typeof grain;
  ink: number;
  floor: number;
  light: number;
  edge: number;
  field: number;
}

function meadow(g: Graphics, x: number, y: number, r: number) {
  g.poly([
    x - 13,
    y - 1,
    x - 18,
    y - 6,
    x - 8,
    y - 3,
    x - 10,
    y - r,
    x,
    y - 2,
    x + 11,
    y - r * 0.6,
    x + 6,
    y,
  ]);
  g.poly([x + 11, y, x + 19, y - 7, x + 16, y]);
}

function water(g: Graphics, x: number, y: number, r: number) {
  const w = r * 3.5;
  g.poly([x - w, y, x, y - 3, x + w, y - 2, x + 11, y + 1]);
  g.poly([x - 6, y + 5, x + w * 0.35, y + 3, x + w * 0.8, y + 6, x + 2, y + 7]);
}

function ice(g: Graphics, x: number, y: number, r: number) {
  const w = r * 1.6;
  g.poly([x - w, y + 5, x + 2, y - 8, x + w, y - 8, x + 5, y + 6]);
  g.poly([x + 11, y + 6, x + w + 6, y - 8, x + w + 13, y - 8, x + 18, y + 6]);
}

function crumb(g: Graphics, x: number, y: number, r: number) {
  g.poly([
    x - r,
    y,
    x - 4,
    y - 4,
    x + r,
    y - 3,
    x + r * 0.5,
    y + 3,
    x - 7,
    y + 2,
  ]);
  g.poly([x + 11, y + 7, x + 19, y + 3, x + 21, y + 7]);
}

const grain = { meadow, water, ice, crumb };

/** Keep the y11 contact line clear. The front lip takes the heavier pattern. */
export function lay(g: Graphics, roll: () => number, p: Paint) {
  g.rect(0, 0, 1024, 360).fill(p.field);
  g.rect(0, 61, 1024, 6).fill({ color: p.ink, alpha: 0.22 });
  g.rect(0, 0, 1024, 62).fill(p.ink);
  g.rect(0, 3, 1024, 34).fill(p.floor);
  g.rect(0, 3, 1024, 4).fill({ color: p.ink, alpha: 0.15 });
  g.rect(0, 35, 1024, 4).fill(p.light);
  g.rect(0, 42, 1024, 16).fill(p.edge);
  const fleck = grain[p.grain];
  for (let i = 0; i < 64; i++) {
    const x = 55 + roll() * 914;
    const y = 83 + roll() * 265;
    fleck(g, x, y, 6 + roll() * 9);
    if (i % 16 === 15)
      g.fill({ color: i % 32 === 15 ? p.light : p.ink, alpha: 0.17 });
  }
}

/** Thin scuffs or low reflections on the plane of the road. */
export function sheen(
  g: Graphics,
  roll: () => number,
  shade: number,
  shine: number,
) {
  for (let i = 0; i < 32; i++) {
    const x = 3 + roll() * 944,
      y = 10 + roll() * 21,
      r = 15 + roll() * 61;
    g.poly([x, y, x + r * 0.7, y - 2, x + r, y, x + r * 0.32, y + 2]);
    if (i % 8 === 7) g.fill({ color: i < 16 ? shade : shine, alpha: 0.19 });
  }
}

/** A small cluster in each phone-width stretch, with the first just below the lip. */
export function alongVerge(
  roll: () => number,
  draw: (x: number, y: number, i: number) => void,
) {
  for (let row = 0; row < 3; row++) {
    const cells = row === 1 ? 3 : 4;
    const pitch = 1024 / cells;
    for (let i = 0; i < cells; i++) {
      const x = i * pitch + 55 + roll() * (pitch - 110);
      const y = 98 + row * 98 + roll() * 17;
      draw(x, y, row * 4 + i);
    }
  }
}

/** Oblique joints where the slabs turn down to meet the fascia. */
export function slabs(
  g: Graphics,
  shade: number,
  shine: number,
  spacing = 128,
) {
  for (let x = spacing / 2; x < 1024; x += spacing) {
    g.moveTo(x - 9, 3)
      .lineTo(x + 6, 35)
      .stroke({ color: shade, width: 2 });
    g.moveTo(x - 6, 3)
      .lineTo(x + 9, 35)
      .stroke({ color: shine, width: 2 });
  }
}

/** Chip the edges of a broad stripe, within the wrap. */
export function nick(
  g: Graphics,
  roll: () => number,
  y: number,
  color: number,
) {
  for (let x = 26; x < 1024; x += 64) {
    const r = 10 + roll() * 14;
    const h = 3 + roll() * 5;
    g.poly([
      x - r,
      y,
      x - r * 0.33,
      y - h,
      x + r,
      y - 2,
      x + r * 0.6,
      y + 3,
      x,
      y + 1,
    ]);
  }
  g.fill(color);
}
