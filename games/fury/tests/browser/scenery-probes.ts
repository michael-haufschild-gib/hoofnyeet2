import { mkdirSync, writeFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import sharp from 'sharp';
import {
  realmArt,
  standardRoute,
  type RealmId,
} from '../../src/sim/content/realms';
import { composePicture } from '../../src/view/scenery/composition';
import type { Layout } from '../../src/view/stage';

/** Grey levels one pixel's difference counts for at most, in bandShift. */
const CAP = 24;
/** Where a still of `name` goes for the engine `project`. */
export function stillPath(project: string, name: string) {
  const dir = 'output/parallax/' + project;
  mkdirSync(dir, { recursive: true });
  return dir + '/' + name + '.png';
}

/** The stage as the renderer draws it, PNG bytes kept at `path`, then one grey byte a CSS px. */
export async function stageGrey(page: Page, layout: Layout, path: string) {
  const base64 = await page.evaluate(async () => {
    const bytes = await window.__kiln?.capture();
    if (!bytes) throw new Error('window.__kiln is missing');
    let text = '';
    for (let i = 0; i < bytes.length; i += 0x8000)
      text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(text);
  });
  const png = Buffer.from(base64, 'base64');
  writeFileSync(path, png);
  const { data, info } = await sharp(png)
    .resize(Math.round(layout.width), Math.round(layout.height), {
      fit: 'fill',
    })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/** A rendered frame or a painting sampled at one grey value per CSS pixel. */
export type Grey = Awaited<ReturnType<typeof stageGrey>>;

/**
 * The painting at `path` in grey as the scenery frames it at rest on `layout`,
 * from the top of the screen down to the top of the lane.
 */
export async function framedPainting(
  path: string,
  layout: Layout,
): Promise<Grey> {
  const realm = standardRoute().find((id) => realmArt(id) === path) ?? null;
  const level = Number(path.match(/place-(\d+)\.webp$/)?.[1] ?? '0');
  const picture = sharp('public' + path);
  const { width, height } = await picture.metadata();
  const { span, top, pan } = composePicture(
    realm,
    layout.width,
    layout.ground,
    layout.lane,
    level,
  );
  const w = Math.round(span);
  const h = Math.round((height * span) / width);
  const left = Math.round((w - layout.width) / 2 - pan);
  const right = left + Math.round(layout.width);
  const { data, info } = await picture
    .resize(w, h, { fit: 'fill' })
    .extract({
      left: Math.max(0, left),
      top: Math.round(-top),
      width: Math.min(w, right) - Math.max(0, left),
      height: Math.round(layout.lane),
    })
    .extend({
      left: Math.max(0, -left),
      right: Math.max(0, right - w),
      extendWith: 'mirror',
    })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

// A banner or moving prop can have more contrast than the whole painting.
// Match patches independently so it can only spoil the area it covers.
const PATCH = 32;

function patchMatch(shot: Grey, painting: Grey, left: number, top: number) {
  const right = Math.min(left + PATCH, painting.width);
  const bottom = Math.min(top + PATCH, painting.height);
  const n = bottom - top;
  let a = 0;
  let b = 0;
  let aa = 0;
  let bb = 0;
  let ab = 0;
  for (let y = top; y < bottom; y++) {
    // Sum across each row to tolerate small horizontal shifts from camera shake.
    let s = 0;
    let p = 0;
    for (let x = left; x < right; x++) {
      s += shot.data[y * shot.width + x] ?? 0;
      p += painting.data[y * painting.width + x] ?? 0;
    }
    a += s;
    b += p;
    aa += s * s;
    bb += p * p;
    ab += s * p;
  }
  const reference = n * bb - b * b;
  if (reference === 0) return 0;
  // Ordinary correlation gives a faint copy full credit during a fade.
  // Keep the painting's contrast as the floor so half strength scores half.
  const spread = reference * Math.max(reference, n * aa - a * a);
  const match = (n * ab - a * b) / Math.sqrt(spread);
  return match * (right - left) * n;
}

/** Area-weighted match above the lane, from −1 for inverted to 1 for identical. */
export function skyLikeness(shot: Grey, painting: Grey) {
  if (shot.width !== painting.width || shot.height < painting.height) return 0;
  let sum = 0;
  for (let y = 0; y < painting.height; y += PATCH)
    for (let x = 0; x < painting.width; x += PATCH)
      sum += patchMatch(shot, painting, x, y);
  return sum / (painting.width * painting.height);
}

/** Match the visible backdrop, rejecting a blank or ambiguous frame. */
export function likeliest(shot: Grey, paintings: ReadonlyMap<RealmId, Grey>) {
  let winner: RealmId | null = null;
  let best = 0;
  let next = 0;
  for (const [realm, painting] of paintings) {
    const score = skyLikeness(shot, painting);
    if (score > best) {
      next = best;
      best = score;
      winner = realm;
    } else next = Math.max(next, score);
  }
  // Require a visible signal and a ten percent lead, even behind a busy crowd.
  return best >= 0.05 && next <= best * 0.9 ? winner : null;
}

// A project compares every sky against the same reference set, one page at a time.
let lastFrame: { key: string; set: ReadonlyMap<RealmId, Grey> } | undefined;

/** Every world's painting framed on `layout`. */
export async function allPaintings(layout: Layout) {
  const key = [layout.width, layout.ground, layout.lane].join(':');
  if (lastFrame?.key === key) return lastFrame.set;
  const framed = new Map<RealmId, Grey>();
  for (const realm of standardRoute())
    framed.set(realm, await framedPainting(realmArt(realm), layout));
  lastFrame = { key, set: framed };
  return framed;
}

/** A part of a picture, as shares of its width and height. */
export interface Band {
  readonly x: readonly [number, number];
  readonly y: readonly [number, number];
}

/**
 * How far right, in px, the picture inside the band of `a` (shares of its
 * width and height) moved to land in `b`: the shift from `from` to `to` px
 * with the least mean difference, each pixel's capped at CAP so the
 * banners, popups and actors that moved otherwise cannot outweigh it.
 */
export function bandShift(
  a: Grey,
  b: Grey,
  band: Band,
  from: number,
  to: number,
) {
  const [x0, x1] = band.x.map((share) => Math.round(share * a.width));
  const [y0, y1] = band.y.map((share) => Math.round(share * a.height));
  let best = { shift: 0, cost: Infinity };
  for (let shift = from; shift <= to; shift += 1) {
    let sum = 0;
    let count = 0;
    for (let y = y0 ?? 0; y < (y1 ?? 0); y += 2)
      for (
        let x = Math.max(x0 ?? 0, -shift);
        x < Math.min(x1 ?? 0, a.width - shift);
        x += 1
      ) {
        sum += Math.min(
          CAP,
          Math.abs(
            (a.data[y * a.width + x] ?? 0) -
              (b.data[y * b.width + x + shift] ?? 0),
          ),
        );
        count += 1;
      }
    const cost = count > 0 ? sum / count : Infinity;
    if (cost < best.cost) best = { shift, cost };
  }
  return best.shift;
}

/** Measure the 90th percentile light loss. Drifting white clouds can brighten this band. */
export function skyDimming(actual: Grey, painted: Grey, layout: Layout) {
  const errors: number[] = [];
  const top = Math.ceil(layout.board.bottom + 3);
  const bottom = Math.floor(Math.max(top + 18, layout.sky.top - 6));
  for (let y = top; y < bottom; y += 1) {
    for (let x = 4; x < actual.width - 4; x += 1) {
      const i = y * actual.width + x;
      errors.push(Math.max(0, (painted.data[i] ?? 0) - (actual.data[i] ?? 0)));
    }
  }
  errors.sort((a, b) => a - b);
  return errors[Math.floor(errors.length * 0.9)];
}
