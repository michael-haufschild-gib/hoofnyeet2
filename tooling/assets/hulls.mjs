#!/usr/bin/env node
/**
 * Writes games/fury/src/rigs/pony.hulls.gen.json: the outline of each
 * picture the pony's ragdoll gives a body, measured as
 * quarry:scripts/measure-art.mjs measured quarry:lib/game/art-metrics.json.
 * Each is the convex hull of the pixels more than ALPHA opaque, in 0..1 of
 * the picture's width and height, trimmed to at most CORNERS corners by
 * dropping the corner whose loss shrinks it least, so a body never reaches
 * past the paint and Rapier gets a small hull.
 *
 *   node tooling/assets/hulls.mjs
 */

import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { format } from 'oxfmt';
import sharp from 'sharp';

const ROOT = join(import.meta.dirname, '..', '..');
const OUT = 'games/fury/src/rigs/pony.hulls.gen.json';
/** The pony's pictures that become bodies, as games/fury/src/rigs/pony.ts names their frames. */
const PICTURES = [
  'sprites/torso',
  'sprites/head',
  'sprites/tail',
  'sprites/straightLeg',
];
/** Alpha above which a pixel is paint, as the quarry measured it. */
const ALPHA = 120;
const CORNERS = 12;

/** Twice the signed area of the turn o → a → b; negative turns clockwise on screen. */
function cross(o, a, b) {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

/** One side of the monotone-chain hull over sorted points, without its last point. */
function hullSide(points) {
  const out = [];
  for (const p of points) {
    while (out.length >= 2 && cross(out.at(-2), out.at(-1), p) <= 0) out.pop();
    out.push(p);
  }
  return out.slice(0, -1);
}

/** The leftmost and rightmost paint of every row of `image`, in pixels, and its size. */
async function paint(image) {
  const { data, info } = await image
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const points = [];
  for (let y = 0; y < info.height; y += 1) {
    const row = [];
    for (let x = 0; x < info.width; x += 1)
      if (data[(y * info.width + x) * 4 + 3] > ALPHA) row.push(x);
    if (row.length > 0) points.push([row[0], y], [row.at(-1), y]);
  }
  return { points, width: info.width, height: info.height };
}

/** `corners` with the one whose triangle with its neighbours is smallest dropped until CORNERS are left. */
function trim(corners) {
  const left = [...corners];
  while (left.length > CORNERS) {
    let smallest = 0;
    let least = Infinity;
    for (let i = 0; i < left.length; i += 1) {
      const area = Math.abs(
        cross(left.at(i - 1), left[i], left[(i + 1) % left.length]),
      );
      if (area < least) [smallest, least] = [i, area];
    }
    left.splice(smallest, 1);
  }
  return left;
}

/** The trimmed hull of `picture` in 0..1 of its size, and the size. */
async function measure(picture) {
  const bytes = await readFile(join(ROOT, 'public', 'art', picture + '.webp'));
  const { points, width, height } = await paint(sharp(bytes));
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const hull = [...hullSide(points), ...hullSide([...points].reverse())];
  return {
    width,
    height,
    hull: trim(hull).map(([x, y]) => [
      Number((x / width).toFixed(4)),
      Number((y / height).toFixed(4)),
    ]),
  };
}

const hulls = {};
for (const picture of PICTURES) hulls[picture] = await measure(picture);
const { code, errors } = await format(OUT, JSON.stringify(hulls), {
  printWidth: 80,
});
if (errors.length > 0)
  throw new Error(`oxfmt could not format ${OUT}: ${JSON.stringify(errors)}`);
await writeFile(join(ROOT, OUT), code);
