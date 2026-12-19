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

/**
 * How alike the sky of `shot` is to `painting`: their correlation over
 * the rows from a tenth of the screen down to the top of the lane, 1 for
 * the same picture under any brightness and contrast, near 0 for another.
 */
export function skyLikeness(shot: Grey, painting: Grey) {
  const sums = { n: 0, a: 0, b: 0, aa: 0, bb: 0, ab: 0 };
  for (let y = Math.round(shot.height * 0.1); y < painting.height; y += 1)
    for (let x = 0; x < painting.width; x += 1) {
      const a = shot.data[y * shot.width + x] ?? 0;
      const b = painting.data[y * painting.width + x] ?? 0;
      sums.n += 1;
      sums.a += a;
      sums.b += b;
      sums.aa += a * a;
      sums.bb += b * b;
      sums.ab += a * b;
    }
  const [ma, mb] = [sums.a / sums.n, sums.b / sums.n];
  const spread = (sums.aa / sums.n - ma * ma) * (sums.bb / sums.n - mb * mb);
  return (sums.ab / sums.n - ma * mb) / Math.sqrt(spread);
}

/** The world among `paintings` whose painting the sky of `shot` is most like. */
export function likeliest(shot: Grey, paintings: ReadonlyMap<RealmId, Grey>) {
  let best: { realm: RealmId | null; likeness: number } = {
    realm: null,
    likeness: -1,
  };
  for (const [realm, painting] of paintings) {
    const likeness = skyLikeness(shot, painting);
    if (likeness > best.likeness) best = { realm, likeness };
  }
  return best.realm;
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
