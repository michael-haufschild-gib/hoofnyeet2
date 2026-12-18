import { mkdirSync, writeFileSync } from 'node:fs';
import { test, type Page } from '@playwright/test';
import sharp from 'sharp';
import {
  defaultFurySave,
  FURY_SAVE_KEY,
  parseFurySave,
} from '../../src/save/save';
import {
  realmArt,
  realmAt,
  standardRoute,
  type RealmId,
} from '../../src/sim/content/realms';
import { STEP } from '../../src/sim/tuning';
import { perfectBot, recordFury, type Recording } from '../support/fury-bot';
import type { Layout } from '../../src/view/stage';
import {
  callFury,
  expect,
  furyState,
  prepare,
  seekTick,
  startRun,
  watch,
  type SeekTaps,
} from './fury-fixtures';
import { layoutOf } from './fury-probes';

/**
 * The scenery of games/fury/src/view/arena/parallax.ts in the real game:
 * every world opens on its own painting, a still of each kept under
 * output/parallax/ for the eye; on the trip out of the first world the
 * painting follows its share of the track's roll, and the next world fades
 * in over it.
 */

/** A player past the tutorial, so the title goes straight to a run. */
const RETURNING = { tutorialDone: true, runs: 3 };
/** The host's own save key (games/fury/src/game.ts#FURY_SAVE); while it is empty the title reads FURY_SAVE_KEY. */
const HOST_SAVE_KEY = 'hoof-and-yeet:fury';
/** Ticks into a level its painting is matched at: on screen, before the fight fills the sky. */
const SEEN_TICK = 60;
/** Ticks into a level each world's still is taken, the perfect bot kicking: past the intro and its banners, mid-fight. */
const STILL_TICK = 720;
/** Grey levels one pixel's difference counts for at most, in bandShift. */
const CAP = 24;
/** DEPTH.painting of games/fury/src/view/arena/parallax.ts: the share of the track's roll the painting follows. */
const PAINTING_DEPTH = 0.08;
/** games/fury/src/view/arena/parallax.ts#Painting's framing: the share of a painting sunk behind the track, and how far past the screen it is drawn. */
const SUNK = 0.13;
const COVER = 1.04;
/**
 * The looks at the next world's fade, each named for its still, and the
 * seconds of the views' time it plays on for first: from the world's first
 * frame to 0.2 s and 0.35 s in, while the fade (FADE_S, 0.6 s) is under way,
 * then to 0.95 s, when it is done.
 */
const FADE_LOOKS = [
  ['trip-arrival-early', 0.2],
  ['trip-arrival-later', 0.15],
  ['trip-arrival', 0.6],
] as const;
/** games/fury/src/view/scene.ts: the most seconds the views move on in one frame (LEGACY_MAX_DT). */
const MAX_DT = 0.05;

/** Where a still of `name` goes for the engine `project`. */
function stillPath(project: string, name: string) {
  const dir = 'output/parallax/' + project;
  mkdirSync(dir, { recursive: true });
  return dir + '/' + name + '.png';
}

/** The stage as the renderer draws it, PNG bytes kept at `path`, then one grey byte a CSS px. */
async function stageGrey(page: Page, layout: Layout, path: string) {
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

type Grey = Awaited<ReturnType<typeof stageGrey>>;

/**
 * `realm`'s painting in grey as the scenery frames it at rest on `layout`,
 * from the top of the screen down to the top of the lane.
 */
async function framedPainting(realm: RealmId, layout: Layout): Promise<Grey> {
  const picture = sharp('public' + realmArt(realm));
  const { width, height } = await picture.metadata();
  const scale =
    Math.max(layout.width / width, layout.ground / (height * (1 - SUNK))) *
    COVER;
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  const { data, info } = await picture
    .resize(w, h, { fit: 'fill' })
    .extract({
      left: Math.round((w - layout.width) / 2),
      top: Math.round(h * (1 - SUNK) - layout.ground),
      width: Math.round(layout.width),
      height: Math.round(layout.lane),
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
function skyLikeness(shot: Grey, painting: Grey) {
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
function likeliest(shot: Grey, paintings: ReadonlyMap<RealmId, Grey>) {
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

/** Every world's painting framed on `layout`. */
async function allPaintings(layout: Layout) {
  const framed = new Map<RealmId, Grey>();
  for (const realm of standardRoute())
    framed.set(realm, await framedPainting(realm, layout));
  return framed;
}

/** A part of a picture, as shares of its width and height. */
interface Band {
  readonly x: readonly [number, number];
  readonly y: readonly [number, number];
}

/**
 * How far right, in px, the picture inside the band of `a` (shares of its
 * width and height) moved to land in `b`: the shift from `from` to `to` px
 * with the least mean difference, each pixel's capped at CAP so the
 * banners, popups and actors that moved otherwise cannot outweigh it.
 */
function bandShift(a: Grey, b: Grey, band: Band, from: number, to: number) {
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

/** The taps of a bot's inputs, for seekTick. */
function tapsOf(inputs: Recording['inputs']) {
  const taps: SeekTaps = [];
  for (const [tick, input] of inputs)
    if (input === 'L' || input === 'R') taps.push([tick, input]);
  return taps;
}

/** Seconds into the trip out of the level on screen, or -1 off it. */
async function tripTime(page: Page) {
  const s = await furyState(page);
  return s.phase === 'travel' ? s.time - s.since : -1;
}

/** Resolves once the run's pause has reached it. */
async function paused(page: Page) {
  await expect
    .poll(() => page.evaluate(() => window.__kiln?.run.status.get().kind))
    .toBe('paused');
}

/**
 * Lets the run play on until its trip is `at` seconds in, pauses it there
 * and returns its state and the stage as drawn (PNG at `path`): paused,
 * the views stand still where the last frame put them.
 */
async function holdTrip(page: Page, at: number, layout: Layout, path: string) {
  await page.evaluate(() => window.__kiln?.run.resume());
  await expect
    .poll(() => tripTime(page), { intervals: [20], timeout: 30_000 })
    .toBeGreaterThanOrEqual(at);
  await page.evaluate(() => window.__kiln?.run.pause());
  await paused(page);
  const state = await furyState(page);
  expect(state.phase).toBe('travel');
  return { state, grey: await stageGrey(page, layout, path) };
}

/**
 * Lets the run play on until the views have moved `seconds` on in its
 * level `stop`, counted frame by frame as games/fury/src/view/scene.ts
 * counts them (STEP a tick stepped, at most MAX_DT a frame), then pauses it.
 */
async function playViews(page: Page, stop: number, seconds: number) {
  await page.evaluate(
    ([want, span, most, tick]) =>
      new Promise<void>((resolve) => {
        const handle = window.__kiln;
        let step = -1;
        let moved = 0;
        const frame = () => {
          const s = Object(handle?.state());
          const now = Number(Reflect.get(s, 'step'));
          if (Reflect.get(s, 'stop') === want) {
            if (step >= 0) moved += Math.min(most, (now - step) * tick);
            step = now;
          }
          if (moved < span) requestAnimationFrame(frame);
          else {
            handle?.run.pause();
            resolve();
          }
        };
        handle?.run.resume();
        requestAnimationFrame(frame);
      }),
    [stop, seconds, MAX_DT, STEP] as const,
  );
  await paused(page);
}

test('each of the twelve worlds opens its level in route order on its own painting, with no console or page error, a still of each kept under output/parallax', async ({
  page,
  context,
  baseURL,
}, info) => {
  test.setTimeout(360_000);
  await prepare(context, { save: RETURNING, boot: { seed: 11, hold: true } });
  const trouble = watch(page, new URL(baseURL ?? '').origin);
  const route = standardRoute();
  const opened: string[] = [];
  const seen: (RealmId | null)[] = [];
  let paintings: ReadonlyMap<RealmId, Grey> | null = null;
  for (const [stop, realm] of route.entries()) {
    const run = { seed: 11, stop, tries: 0, perks: [], tally: {} };
    const save = JSON.stringify({ ...defaultFurySave(), ...RETURNING, run });
    const resume = stop === 0 ? null : parseFurySave(save).run;
    const played = recordFury(
      { seed: 11, tutorial: false, resume, feats: [] },
      perfectBot,
      (s) => s.step >= STILL_TICK,
    );
    await context.addInitScript(
      ([legacy, host, value]) => {
        localStorage.removeItem(host);
        localStorage.setItem(legacy, value);
      },
      [FURY_SAVE_KEY, HOST_SAVE_KEY, save] as const,
    );
    await page.goto('/');
    await startRun(page, stop === 0 ? 'Start kicking' : 'Keep kicking');
    const layout = await layoutOf(page);
    if (!layout) throw new Error('the level on screen has no layout');
    paintings ??= await allPaintings(layout);
    const name = String(stop + 1).padStart(2, '0') + '-' + realm;
    await seekTick(page, SEEN_TICK, tapsOf(played.inputs));
    const shot = stillPath(info.project.name, name + '-opening');
    seen.push(likeliest(await stageGrey(page, layout, shot), paintings));
    await seekTick(page, STILL_TICK, tapsOf(played.inputs));
    const s = await furyState(page);
    opened.push(realmAt(s.route, s.stop).id);
    await page.screenshot({ path: stillPath(info.project.name, name) });
  }
  expect(opened).toEqual(route);
  expect(seen).toEqual(route);
  expect(trouble.console).toEqual([]);
  expect(trouble.errors).toEqual([]);
});

test('on the trip out of the first world the far painting slides left by 0.08 of the track roll, then the candy painting fades in instead of snapping', async ({
  page,
  context,
  baseURL,
}, info) => {
  test.setTimeout(240_000);
  const run = recordFury({ seed: 11 }, perfectBot, (s) => s.step >= 4800);
  const taps = tapsOf(run.inputs);
  let pick: number | null = null;
  for (const [, input] of run.inputs)
    if (typeof input === 'object') pick ??= input.pick;
  if (pick === null) throw new Error('the bot took no perk before tick 4800');
  await prepare(context, { save: RETURNING, boot: { seed: 11, hold: true } });
  const trouble = watch(page, new URL(baseURL ?? '').origin);
  await page.goto('/');
  await startRun(page);
  await seekTick(page, 4800, taps);
  const layout = await layoutOf(page);
  if (!layout) throw new Error('the level on screen has no layout');
  const perks = page.getByRole('region', { name: 'Choose a perk' });
  await expect(perks).toBeVisible();
  await perks.locator('button.fury-perk').nth(pick).click();
  // A held run cannot step past the perk screen, so the trip plays on the page's frames.
  await callFury(page, 'release');
  const near = await holdTrip(
    page,
    0.3,
    layout,
    stillPath(info.project.name, 'trip-near'),
  );
  const far = await holdTrip(
    page,
    0.9,
    layout,
    stillPath(info.project.name, 'trip-far'),
  );
  expect([near.state.stop, far.state.stop]).toEqual([0, 0]);

  // The roll itself, measured in the same pair of frames on the track between the pads, where the painting never shows.
  const ground = layout.ground / layout.height;
  const trackBand: Band = {
    x: [0.22, 0.78],
    y: [ground + 0.004, ground + 0.06],
  };
  const track = bandShift(near.grey, far.grey, trackBand, -1000, 30);
  const skyBand: Band = { x: [0.02, 0.98], y: [0.12, 0.5] };
  const painting = bandShift(near.grey, far.grey, skyBand, -300, 30);
  expect(track).toBeLessThan(-200);
  expect(Math.abs(painting / track - PAINTING_DEPTH)).toBeLessThan(0.008);

  // On into the next world: a fade makes its sky more like candy's painting at each look, a snap at one.
  const candy = await framedPainting('candy', layout);
  const likeness: number[] = [];
  let shot: Grey | null = null;
  for (const [name, seconds] of FADE_LOOKS) {
    await playViews(page, 1, seconds);
    shot = await stageGrey(page, layout, stillPath(info.project.name, name));
    likeness.push(skyLikeness(shot, candy));
  }
  const [early = 0, later = 0, done = 0] = likeness;
  expect(later - early).toBeGreaterThan(0.04);
  expect(done - later).toBeGreaterThan(0.04);
  const arrived = await furyState(page);
  expect(realmAt(arrived.route, arrived.stop).id).toBe('candy');
  expect(shot && likeliest(shot, await allPaintings(layout))).toBe('candy');
  expect(trouble.console).toEqual([]);
  expect(trouble.errors).toEqual([]);
});
