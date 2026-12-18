import { test } from '@playwright/test';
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
const PELICAN = '/arcade/menagerie.webp';

test('a missing trophy, banner pilot and physics module leave the current fight playable without page errors', async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  const missing = new Set<string>();
  page.on('pageerror', (e) => errors.push(e.message));
  const run = { ...createFury({ seed: 11 }).checkpoint, stop: 3 };
  await prepare(context, {
    save: { tutorialDone: true, runs: 3, run },
    boot: { seed: 11, hold: true },
  });
  await page.route(
    (url) =>
      [PELICAN, TROPHY].includes(url.pathname) ||
      url.pathname.endsWith('.wasm'),
    (route) => {
      const path = new URL(route.request().url()).pathname;
      missing.add(path.endsWith('.wasm') ? 'physics' : path);
      return route.fulfill({ status: 404 });
    },
  );
  await page.goto('/');
  await startRun(page, 'Keep kicking');
  await callFury(page, 'assetsIdle');
  await seekTick(page, 300);
  expect((await furyState(page)).phase).toBe('wave');
  expect([...missing].sort()).toEqual([TROPHY, PELICAN, 'physics']);
  expect(errors).toEqual([]);
});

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
  expect(await page.evaluate(() => window.__kiln?.run.status.get().kind)).toBe(
    'paused',
  );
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
