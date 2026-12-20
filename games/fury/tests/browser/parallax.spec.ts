import { test, type Page } from '@playwright/test';
import {
  type Band,
  type Grey,
  stageGrey,
  framedPainting,
  skyLikeness,
  likeliest,
  allPaintings,
  bandShift,
  skyDimming,
} from './scenery-probes';
import {
  defaultFurySave,
  FURY_SAVE_KEY,
  parseFurySave,
} from '../../src/save/save';
import { realmArt, realmAt, standardRoute } from '../../src/sim/content/realms';
import type { FuryArt } from '../../src/view/art';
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
import { layoutOf, stillPath, trackPrints } from './fury-probes';

/**
 * The scenery of games/fury/src/view/arena/parallax.ts in the real game:
 * every world opens on its own painting. FURY_GALLERY=1 saves stills in
 * output/parallax/ for review. On the trip out of the first world the
 * painting follows its share of the track's roll, and the next world fades
 * in over it.
 */

/** A player past the tutorial, so the title goes straight to a run. */
const RETURNING = { tutorialDone: true, runs: 3 };
/** The host's own save key (games/fury/src/save/save.ts#FURY_SAVE); while it is empty the title reads FURY_SAVE_KEY. */
const HOST_SAVE_KEY = 'hoof-and-yeet:fury';
/** Ticks into a level its painting is matched at: on screen, before the fight fills the sky. */
const SEEN_TICK = 60;
/** Ticks into a level each world's still is taken, the perfect bot kicking: past the intro and its banners, mid-fight. */
const STILL_TICK = 720;
/** DEPTH.painting of games/fury/src/view/arena/parallax.ts: the share of the track's roll the painting follows. */
const PAINTING_DEPTH = 0.08;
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
 * and returns its state and the rendered stage. While paused,
 * the views stand still where the last frame put them.
 */
async function holdTrip(page: Page, at: number, layout: Layout, path?: string) {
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

for (const [stop, realm] of standardRoute().entries())
  test(`world ${stop + 1} of the route, ${realm}, opens its level on its own painting with no console or page error`, async ({
    page,
    context,
    baseURL,
  }, info) => {
    await prepare(context, { save: RETURNING, boot: { seed: 11, hold: true } });
    const trouble = watch(page, new URL(baseURL ?? '').origin);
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
    const paintings = await allPaintings(layout);
    const name = String(stop + 1).padStart(2, '0') + '-' + realm;
    await seekTick(page, SEEN_TICK, tapsOf(played.inputs));
    const shot = stillPath('parallax', info.project.name, name + '-opening');
    const seen = likeliest(await stageGrey(page, layout, shot), paintings);
    await seekTick(page, STILL_TICK, tapsOf(played.inputs));
    const s = await furyState(page);
    const path = stillPath('parallax', info.project.name, name);
    if (path) await page.screenshot({ path });
    expect([realmAt(s.route, s.stop).id, seen]).toEqual([realm, realm]);
    expect(trouble.console).toEqual([]);
    expect(trouble.errors).toEqual([]);
  });

/** The departing painting is needed to the end of the fade, then its decoded memory can go. */
async function farmOnBoard(page: Page) {
  return page.evaluate((path) => {
    const art: FuryArt = Reflect.get(Object(window.__kiln), 'art');
    return art.get(path).width > 1;
  }, realmArt('farm'));
}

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
    if (typeof input === 'object' && 'pick' in input) pick ??= input.pick;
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
  // Measure the trip at the pace of the page's frames.
  await callFury(page, 'release');
  const near = await holdTrip(
    page,
    0.3,
    layout,
    stillPath('parallax', info.project.name, 'trip-near'),
  );
  const far = await holdTrip(
    page,
    0.9,
    layout,
    stillPath('parallax', info.project.name, 'trip-far'),
  );
  expect([near.state.stop, far.state.stop]).toEqual([0, 0]);
  expect(await trackPrints(page)).toEqual(['farm']);
  expect(await farmOnBoard(page)).toBe(true);

  // The painted track runs to the canvas edges. Stop above the fixed button rims.
  const ground = layout.ground / layout.height;
  const trackBand: Band = {
    x: [0, 1],
    y: [ground, (layout.pads.L.y - 4 * layout.ui) / layout.height],
  };
  const track = bandShift(near.grey, far.grey, trackBand, -1000, 30);
  const skyBand: Band = { x: [0.02, 0.98], y: [0.12, 0.5] };
  const painting = bandShift(near.grey, far.grey, skyBand, -300, 30);
  expect(track).toBeLessThan(-200);
  expect(Math.abs(painting / track - PAINTING_DEPTH)).toBeLessThan(0.008);

  // On into the next world: a fade makes its sky more like candy's painting at each look, a snap at one.
  const candy = await framedPainting(realmArt('candy'), layout);
  const likeness: number[] = [];
  let shot: Grey | null = null;
  for (const [name, seconds] of FADE_LOOKS) {
    await playViews(page, 1, seconds);
    shot = await stageGrey(
      page,
      layout,
      stillPath('parallax', info.project.name, name),
    );
    likeness.push(skyLikeness(shot, candy));
  }
  const [early = 0, later = 0, done = 0] = likeness;
  expect(later - early).toBeGreaterThan(0.04);
  expect(done - later).toBeGreaterThan(0.04);
  const arrived = await furyState(page);
  expect(realmAt(arrived.route, arrived.stop).id).toBe('candy');
  expect(await trackPrints(page)).toEqual(['candy']);
  expect(await farmOnBoard(page)).toBe(false);
  expect(shot && likeliest(shot, await allPaintings(layout))).toBe('candy');
  expect(trouble.console).toEqual([]);
  expect(trouble.errors).toEqual([]);
});

/** A splat can cover one part of this strip. The damage vignette must leave the rest in daylight. */
function shadowedSky(before: Grey, after: Grey, layout: Layout) {
  const row = Math.round((layout.board.bottom + layout.sky.top) / 2);
  let dimmed = 0;
  for (let x = 0; x < before.width; x++) {
    const i = row * before.width + x;
    if ((before.data[i] ?? 0) - (after.data[i] ?? 0) > 20) dimmed++;
  }
  return dimmed / before.width;
}

test('after two Suns the painted sky stays bright with cloaked enemies, on impact and down to the last heart', async ({
  page,
  context,
}, info) => {
  const run = { seed: 11, stop: 24, tries: 0, perks: [], tally: {} };
  const save = parseFurySave(
    JSON.stringify({ ...defaultFurySave(), ...RETURNING, run }),
  );
  await prepare(context, { save, boot: { seed: 11, hold: true } });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await startRun(page, 'Keep kicking');
  const opening = recordFury(
    { seed: 11, resume: save.run },
    () => {},
    (s) => s.tally.hurts > 0,
  );
  await seekTick(page, opening.end - 2);
  const state = await furyState(page);
  expect(state.stop).toBe(24);
  expect(state.enemies.some((e) => !e.crossed)).toBe(true);
  expect(state.muts).toContain('dark');
  expect(state.tally.hurts).toBe(0);
  const layout = await layoutOf(page);
  if (!layout) throw new Error('the level on screen has no layout');
  const shot = await stageGrey(
    page,
    layout,
    stillPath('parallax', info.project.name, 'second-dawn'),
  );
  const painted = await framedPainting('/arcade/places/place-25.webp', layout);
  expect(skyDimming(shot, painted, layout)).toBeLessThan(15);

  const idle = recordFury(
    { seed: 11, resume: save.run },
    () => {},
    (s) => s.pony.hearts === 1,
  );
  // Catch the wound itself and the standing warning, both before the next hit can land.
  for (const delay of [2, 96]) {
    await seekTick(page, idle.end + delay);
    expect((await furyState(page)).pony.hearts).toBe(1);
    const hurt = await stageGrey(
      page,
      layout,
      stillPath('parallax', info.project.name, 'last-heart-dawn-' + delay),
    );
    expect(shadowedSky(shot, hurt, layout)).toBeLessThan(0.33);
  }
});
