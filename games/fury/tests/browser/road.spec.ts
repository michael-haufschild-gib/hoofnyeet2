import { test, type Page } from '@playwright/test';
import type { RenderHost } from '../../../../packages/render/src/index';
import type { FuryArt } from '../../src/view/art';
import { BANNER_PILOT } from '../../src/view/players/program';
import { realmArt } from '../../src/sim/content/realms';
import { perfectBot, recordFury } from '../support/fury-bot';
import { createFury } from '../../src/sim/sim';
import { mediaRequests } from './fury-probes';
import {
  callFury,
  expect,
  furyState,
  prepare,
  runPlaying,
  type SeekTaps,
  seekTick,
  startRun,
} from './fury-fixtures';

test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const TROPHY = '/arcade/gear/sneeze.webp';

for (const path of [TROPHY, BANNER_PILOT, '/audio/boss-act1.mp3', '.wasm']) {
  test(`a missing ${path} blocks the opening frame until Retry completes the same level`, async ({
    page,
    context,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const run = { ...createFury({ seed: 11 }).checkpoint, stop: 3 };
    await prepare(context, {
      save: { tutorialDone: true, runs: 3, run },
      boot: { seed: 11, hold: true },
    });
    const blocked = (url: URL) => url.pathname.endsWith(path);
    await page.route(blocked, (route) => route.fulfill({ status: 404 }));
    await page.goto('/');
    await page.getByRole('button', { name: /Keep kicking/ }).click();
    await expect(page.getByRole('alert')).toContainText('cable');
    await expect(page.getByRole('button', { name: 'Pause' })).toHaveCount(0);
    expect(
      await page.evaluate(
        () => window.__kiln?.run.status.get().kind ?? 'unmounted',
      ),
    ).toBe('unmounted');
    await page.unroute(blocked);
    await page.getByRole('button', { name: 'Try again' }).click();
    await runPlaying(page);
    const state = await furyState(page);
    expect(state.step).toBe(0);
    expect(state.checkpoint).toEqual(run);
    await seekTick(page, 300);
    expect((await furyState(page)).phase).toBe('wave');
    expect(errors).toEqual([]);
  });
}

const CANDY = '/art/candy-crematorium.webp';

test('a missed next painting stops the trip after banking the perk until the player retries', async ({
  page,
  context,
}) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  let misses = 0;
  const media = mediaRequests(page);
  const tracks = () =>
    [...media]
      .map((url) => url.split('?')[0] ?? '')
      .filter((path) => /^\/audio\/(farm|boss-act1|candy)\.mp3$/.test(path))
      .sort((a, b) => a.localeCompare(b));
  page.on('pageerror', (e) => errors.push(e.message));
  await prepare(context, {
    save: { tutorialDone: true, runs: 3 },
    boot: { seed: 11, hold: true },
  });
  const blocked = (url: URL) => url.pathname === CANDY;
  await page.route(blocked, (route) => {
    misses++;
    return route.fulfill({ status: 404 });
  });
  const run = recordFury({ seed: 11 }, perfectBot, (s) => s.phase === 'pick');
  const taps: SeekTaps = [];
  for (const [tick, input] of run.inputs)
    if (input === 'L' || input === 'R') taps.push([tick, input]);
  await page.goto('/');
  await startRun(page);
  await callFury(page, 'assetsIdle');
  expect(tracks()).toEqual(['/audio/boss-act1.mp3', '/audio/farm.mp3']);
  await seekTick(page, run.end, taps);
  expect(tracks()).toEqual([
    '/audio/boss-act1.mp3',
    '/audio/candy.mp3',
    '/audio/farm.mp3',
  ]);
  const before = misses;
  expect(before).toBeGreaterThan(0);
  const perks = page.getByRole('region', { name: 'Choose a perk' });
  await expect(perks).toBeVisible();
  expect(errors).toEqual([]);
  await perks.locator('button.fury-perk').first().click();
  await callFury(page, 'release');
  await expect(page.getByRole('alert')).toContainText('cable');
  expect(await page.evaluate(() => window.__kiln?.run.status.get())).toEqual({
    kind: 'paused',
    reasons: ['loading'],
  });
  expect((await furyState(page)).phase).toBe('travel');
  expect(misses).toBeGreaterThan(before);
  await page.unroute(blocked);
  await page.getByRole('button', { name: 'Try again' }).click();
  await runPlaying(page);
  await expect.poll(async () => (await furyState(page)).stop).toBe(1);
  await page.getByRole('button', { name: 'Pause' }).click();
  const continued = await furyState(page);
  expect(continued.seed).toBe(11);
  expect(continued.perks).toHaveLength(1);
  expect(continued.pony.hearts).toBe(continued.pony.maxHearts);
  expect(errors).toEqual([]);
});

/** Only coats the rig can still draw and paintings in the trip or the crossfade. */
function tourPictures(page: Page) {
  return page.evaluate(
    (paths) => {
      const host: RenderHost = Reflect.get(
        Object(Reflect.get(Object(window.__kiln?.run), 'd')),
        'render',
      );
      const art: FuryArt = Reflect.get(Object(window.__kiln), 'art');
      return {
        dyed: host.passes
          .live()
          .some((pass) => pass.startsWith('pony-palette:')),
        loaded: paths.map((path) => art.get(path).width > 1),
      };
    },
    [
      realmArt('clock'),
      '/arcade/places/place-13.webp',
      '/arcade/places/place-14.webp',
    ],
  );
}

for (const interrupt of [true, false]) {
  const finish = interrupt ? 'on an immediate restart' : 'after the crossfade';
  test(`leaving Midnight for Buttercup drops the outgoing sky ${finish} and holds level 14 until the next perk screen`, async ({
    page,
    context,
  }) => {
    test.setTimeout(240_000);
    const requests: string[] = [];
    page.on('request', (request) =>
      requests.push(new URL(request.url()).pathname),
    );
    const seed = 11;
    const resume = { ...createFury({ seed }).checkpoint, stop: 11 };
    const run = recordFury(
      { seed, resume },
      perfectBot,
      (s) => s.phase === 'pick',
    );
    const taps: SeekTaps = [];
    for (const [tick, action] of run.inputs)
      if (action === 'L' || action === 'R') taps.push([tick, action]);
    await prepare(context, {
      save: { runs: 1, tutorialDone: true, run: resume },
      boot: { seed, hold: true },
    });
    await page.goto('/');
    await startRun(page, 'Keep kicking');
    await seekTick(page, run.end, taps);
    const ticket = await tourPictures(page);
    const skies = () =>
      requests.filter((url) => url.includes('/arcade/places/'));
    expect(skies()).toEqual(['/arcade/places/place-13.webp']);
    const perks = page.getByRole('region', { name: 'Choose a perk' });
    await perks.locator('button.fury-perk').first().click();
    await expect(perks).toBeHidden();
    const pause = page.getByRole('button', { name: 'Pause' });
    const restart = page.getByRole('button', { name: 'Start this level over' });
    await pause.click();
    const resumeTrip = page.getByRole('button', {
      name: 'Back to the violence',
    });
    await expect(resumeTrip).toBeVisible();
    expect((await furyState(page)).phase).toBe('travel');
    await expect(restart).toHaveCount(0);
    await resumeTrip.click();
    await runPlaying(page);
    await seekTick(page, run.end + 240);
    const fade = await tourPictures(page);
    if (interrupt) {
      await pause.click();
      await restart.click();
      await runPlaying(page);
      expect((await furyState(page)).step).toBe(0);
    } else await seekTick(page, run.end + 330);
    expect((await furyState(page)).stop).toBe(12);
    expect([ticket, fade, await tourPictures(page)]).toEqual([
      { dyed: true, loaded: [true, false, false] },
      { dyed: false, loaded: [true, true, false] },
      { dyed: false, loaded: [false, true, false] },
    ]);
    await pause.click();
    expect(skies()).toEqual(['/arcade/places/place-13.webp']);
    await expect(restart).toBeVisible();
    expect((await furyState(page)).checkpoint.stop).toBe(12);
  });
}

test('one Retry recovers the same checkpoint when a failed boss recording arrives after a missing prize', async ({
  page,
  context,
}) => {
  const run = { ...createFury({ seed: 11 }).checkpoint, stop: 3 };
  await prepare(context, {
    save: { tutorialDone: true, run },
    boot: { seed: 11, hold: true },
  });
  let pictures = 0;
  let tracks = 0;
  let pending: () => void = () => {
    throw new Error('No pending track request');
  };
  let release: () => void = () => {
    throw new Error('No delayed track response');
  };
  const requested = new Promise<void>((resolve) => {
    pending = resolve;
  });
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    (url) => url.pathname === BANNER_PILOT,
    async (route) => {
      const attempt = ++pictures;
      if (attempt > 3) return route.continue();
      if (attempt === 3) await requested;
      return route.fulfill({ status: 404 });
    },
  );
  await page.route(
    (url) => url.pathname === '/audio/boss-act1.mp3',
    async (route) => {
      const attempt = ++tracks;
      if (attempt > 3) return route.continue();
      if (attempt === 3) {
        pending();
        await wait;
      }
      return route.fulfill({ status: 404 });
    },
  );
  try {
    await page.goto('/');
    await page.getByRole('button', { name: /Keep kicking/ }).click();
    await expect(page.getByRole('alert')).toContainText('cable');
    expect([pictures, tracks]).toEqual([3, 3]);
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect.poll(() => pictures).toBe(4);
    await expect(page.getByRole('button', { name: 'Pause' })).toHaveCount(0);
  } finally {
    pending();
    release();
  }
  await runPlaying(page);
  const state = await furyState(page);
  expect(state.step).toBe(0);
  expect(state.checkpoint).toEqual(run);
  expect(tracks).toBe(4);
});
