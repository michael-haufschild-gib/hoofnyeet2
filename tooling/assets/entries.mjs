/**
 * One catalog entry measured from its file in public/: bytes, a picture's
 * size and frames, a sound's MP3 facts, a font's family and weight.
 */

import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { imageSize } from './image-size.mjs';
import { mp3Info } from './mp3.mjs';
import { isObject } from './source.mjs';

/** True for a whole number at least `least`. */
function whole(value, least) {
  return Number.isSafeInteger(value) && value >= least;
}

/** Throws unless `frame` lies inside a `size` picture. */
function inside(name, frame, size) {
  if (frame.x + frame.w > size.w || frame.y + frame.h > size.h)
    throw new Error(
      `frame ${name} [${frame.x}, ${frame.y}, ${frame.w}, ${frame.h}] reaches past the ${size.w} × ${size.h} px picture`,
    );
  return frame;
}

/** Frames given one by one: {name: [x, y, w, h]} in px. */
function listedFrames(frames, size) {
  if (!isObject(frames))
    throw new Error('frames must map names to [x, y, w, h]');
  return Object.fromEntries(
    Object.entries(frames).map(([name, box]) => {
      const valid =
        Array.isArray(box) &&
        box.length === 4 &&
        box.every((n, i) => whole(n, i < 2 ? 0 : 1));
      if (!valid)
        throw new Error(
          `frame ${name} must be [x, y, w, h] in whole px, w and h at least 1`,
        );
      const [x, y, w, h] = box;
      return [name, inside(name, { x, y, w, h }, size)];
    }),
  );
}

/** Frames of a sheet of equal cells, named row by row: {cell: [w, h], names: [...]}. */
function gridFrames(grid, size) {
  const valid =
    isObject(grid) &&
    Array.isArray(grid.cell) &&
    grid.cell.length === 2 &&
    grid.cell.every((n) => whole(n, 1));
  if (!valid || !Array.isArray(grid.names) || grid.names.length === 0)
    throw new Error(
      'grid must be {cell: [w, h], names: [...]} with whole px and at least one name',
    );
  const [w, h] = grid.cell;
  const columns = Math.floor(size.w / w);
  if (columns === 0)
    throw new Error(`a ${w} px cell is wider than the ${size.w} px picture`);
  const twice = grid.names.find(
    (name, index) => grid.names.indexOf(name) !== index,
  );
  if (twice !== undefined) throw new Error(`grid names ${twice} twice`);
  return Object.fromEntries(
    grid.names.map((name, index) => {
      const frame = {
        x: (index % columns) * w,
        y: Math.floor(index / columns) * h,
        w,
        h,
      };
      return [name, inside(name, frame, size)];
    }),
  );
}

/** A picture's entry. */
function imageEntry(spec, bytes) {
  const size = imageSize(bytes);
  const entry = { url: spec.url, bytes: bytes.length, w: size.w, h: size.h };
  if (spec.frames !== undefined)
    return { ...entry, frames: listedFrames(spec.frames, size) };
  if (spec.grid !== undefined)
    return { ...entry, frames: gridFrames(spec.grid, size) };
  return entry;
}

/** A sound's entry. */
function soundEntry(spec, bytes) {
  const { samples, rate, channels, delaySamples, paddingSamples } =
    mp3Info(bytes);
  return {
    url: spec.url,
    bytes: bytes.length,
    samples,
    rate,
    channels,
    delaySamples,
    paddingSamples,
  };
}

/** A font's entry; a WOFF2 file starts with "wOF2". */
function fontEntry(spec, bytes) {
  if (String.fromCharCode(...bytes.subarray(0, 4)) !== 'wOF2')
    throw new Error('it is no WOFF2 font');
  return {
    url: spec.url,
    bytes: bytes.length,
    family: spec.family,
    weight: spec.weight,
  };
}

const MEASURE = { images: imageEntry, sounds: soundEntry, fonts: fontEntry };

/**
 * The catalog entry of `spec` (from `section` of the source) measured from
 * its file under `publicDir`, or null with its problem pushed to `problems`.
 */
export function measureEntry(section, spec, publicDir, where, problems) {
  const file = join(publicDir, spec.url);
  if (!existsSync(file) || !statSync(file).isFile()) {
    problems.push(
      `[AGENT FIX]: ${where}: ${spec.url} is not a file in public/. Fix the url; add no media file unless the user asks for it.`,
    );
    return null;
  }
  try {
    return MEASURE[section](spec, new Uint8Array(readFileSync(file)));
  } catch (error) {
    problems.push(`[AGENT FIX]: ${where}: ${spec.url}: ${error.message}.`);
    return null;
  }
}
