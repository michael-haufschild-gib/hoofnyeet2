import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  expect,
  picturesLoaded,
  prepare,
  readInventory,
  seekTick,
  startRun,
  unlisted,
  watch,
} from './fury-fixtures';
import { test, type Page } from '@playwright/test';

/** Sim seconds of the run on screen. */
function simTime(page: Page) {
  return page.evaluate(() => window.__fury?.state.time ?? -1);
}

/** The phase of the run on screen. */
function phase(page: Page) {
  return page.evaluate(() => window.__fury?.state.phase);
}

/**
 * How far the run's clock moves while 300 ms pass in the page. A pause may
 * take a frame or two to reach the audio device, so callers poll for 0.
 */
async function drift(page: Page) {
  const from = await simTime(page);
  const wall = await page.evaluate(() => performance.now());
  await page.waitForFunction((start) => performance.now() > start + 300, wall, {
    polling: 50,
  });
  return (await simTime(page)) - from;
}

/** Every media path the page requests, with its query. */
function mediaRequests(page: Page) {
  const urls = new Set<string>();
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (/^\/(?:art|arcade|audio|fonts)\//.test(url.pathname))
      urls.add(url.pathname + url.search);
  });
  return urls;
}

/**
 * Requested media without `?v=` and the first 12 hex digits of the file's
 * SHA-256, which a release would serve stale from the browser's cache.
 */
function unversioned(urls: Iterable<string>) {
  return [...urls].filter((url) => {
    const [path = '', query = ''] = url.split('?');
    const file = join('public', decodeURIComponent(path));
    if (!existsSync(file)) return true;
    const hash = createHash('sha256').update(readFileSync(file)).digest('hex');
    return query !== 'v=' + hash.slice(0, 12);
  });
}

/**
 * Counts the taps that reach the run from the page's controls, so the test
 * need not race the sim's lockouts to see each one.
 */
async function spyOnTaps(page: Page) {
  await page.evaluate(() => {
    const fury = window.__fury;
    if (!fury) throw new Error('window.__fury is missing');
    const sides: number[] = [];
    const tap = fury.tap.bind(fury);
    Reflect.set(window, '__taps', sides);
    fury.tap = (side) => {
      sides.push(side);
      tap(side);
    };
  });
  return () => page.evaluate((): unknown => Reflect.get(window, '__taps'));
}

/**
 * The run is held at tick 0 while the keys and the pointer go in, so no wall
 * time passes in it until `release` puts it on the audio clock. From there a
 * pony that stands still is dead in about 8 s; the pause comes first.
 */
test('a returning player kicks, pauses, dies, reads the results and goes again with no errors and only inventoried requests', async ({
  page,
  context,
  baseURL,
}) => {
  await prepare(context, {
    save: { tutorialDone: true, runs: 3 },
    boot: { hold: true },
  });
  const trouble = watch(page, new URL(baseURL ?? '').origin);
  const media = mediaRequests(page);
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Hind Legs of Fury' }),
  ).toBeVisible();
  // Leaving a screen aborts its unloaded images, which Firefox reports as failed.
  await picturesLoaded(page);
  await startRun(page);
  await expect(page.locator('.fury-canvas canvas')).toBeVisible();

  const taps = await spyOnTaps(page);
  const zone = await page
    .getByRole('button', { name: 'Hoof: kick left' })
    .boundingBox();
  if (!zone) throw new Error('the left tap zone is not on screen');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('KeyJ');
  await page.mouse.click(zone.x + zone.width / 2, zone.y + zone.height / 2);
  await expect.poll(taps).toEqual([-1, 1, -1]);
  expect(await simTime(page)).toBe(0);
  await seekTick(page, 4);
  const kick = await page.evaluate(() => window.__fury?.state.pony.lastKick);
  expect(kick?.at).toBeGreaterThan(0);

  const pause = page.getByRole('button', { name: 'Pause' });
  await page.evaluate(() => window.__fury?.release());
  await pause.click();
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
  expect(await phase(page), 'the run died before the pause').not.toBe('dead');
  await expect.poll(() => drift(page)).toBe(0);
  const held = await simTime(page);
  await page.getByRole('button', { name: 'Back to the violence' }).click();
  await expect.poll(() => simTime(page)).toBeGreaterThan(held);

  const results = page.getByRole('region', { name: 'Results' });
  await expect(results).toBeVisible({ timeout: 45_000 });
  await expect(results.getByText(/Killed by /)).toBeVisible();
  await picturesLoaded(page);
  const first = await page.evaluateHandle(() => window.__fury);
  // The next run starts on the audio clock, as a production build starts it.
  await page.evaluate(() => {
    delete window.__furyBoot;
  });
  await results.getByRole('button', { name: /^Again/ }).click();
  await page.waitForFunction(
    (old) => window.__fury !== undefined && window.__fury !== old,
    first,
  );
  await expect(results).toBeHidden();
  await expect.poll(() => simTime(page)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.__fury?.state.stop)).toBe(0);

  expect(trouble.console).toEqual([]);
  expect(trouble.errors).toEqual([]);
  expect(trouble.failed).toEqual([]);
  expect(trouble.foreign).toEqual([]);
  expect(unlisted(trouble.paths, readInventory())).toEqual([]);
  expect(media.size).toBeGreaterThan(0);
  expect(unversioned(media)).toEqual([]);
});

/**
 * Pictures are held until the title is on screen, as on a slow network. A
 * title that renders in slices (React's lazy() retry) makes Firefox abort and
 * refetch each picture still in flight when it commits; see app/main.tsx.
 */
test('pictures that arrive after the title is on screen load on their first request', async ({
  page,
  context,
  baseURL,
}) => {
  await prepare(context, { save: { tutorialDone: true, runs: 3 } });
  const trouble = watch(page, new URL(baseURL ?? '').origin);
  let release = () => {};
  const arrived = new Promise<void>((done) => {
    release = done;
  });
  await page.route(/\/(?:art|arcade)\//, async (route) => {
    await arrived;
    await route.continue();
  });
  await page.goto('/');
  await expect(
    page.getByRole('button', { name: 'Start kicking' }),
  ).toBeVisible();
  release();
  await picturesLoaded(page);
  expect(trouble.failed).toEqual([]);
  expect(trouble.errors).toEqual([]);
});
