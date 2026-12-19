import { test, type Page } from '@playwright/test';
import { hashSeed } from '../../../../../packages/core/src/index';
import { createFury } from '../../../src/sim/sim';
import {
  expect,
  furyState,
  prepare,
  runPlaying,
  startRun,
} from '../fury-fixtures';

const CHECKPOINT = {
  ...createFury({ seed: 48, perks: ['teapot', 'udder'] }).checkpoint,
  stop: 4,
  tries: 2,
};

const MOON = '/audio/moon.mp3';
const FARM = '/audio/farm.mp3';
const SKY = '/arcade/borrowed-farm-sky.webp';
const PONY = '/art/sprites/torso.webp';

function launches(page: Page) {
  const opening: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if ([MOON, FARM, SKY, PONY].includes(path)) opening.push(path);
  });
  return opening;
}

test('a returning title transfers the in-flight Moon loop to Continue once and leaves Farm alone', async ({
  page,
  context,
}) => {
  await prepare(context, { save: { tutorialDone: true, run: CHECKPOINT } });
  const opening = launches(page);
  let release = () => {};
  const arrived = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    (url) => url.pathname === MOON,
    async (route) => {
      await arrived;
      await route.continue();
    },
  );
  try {
    await page.goto('/');
    await expect.poll(() => opening.includes(MOON)).toBe(true);
    await page.locator('.fury-start .fury-play').click();
    await expect(page.locator('.fury-title')).toHaveCount(0);
  } finally {
    release();
  }
  await runPlaying(page);
  expect((await furyState(page)).checkpoint).toEqual(CHECKPOINT);
  expect(opening.sort()).toEqual([PONY, MOON]);
});

test('a daily guide supersedes a saved Moon opening and carries the same pony into Farm', async ({
  page,
  context,
}) => {
  await page.clock.setFixedTime(new Date('2040-06-10T14:30:00Z'));
  await prepare(context, { save: { tutorialDone: true, run: CHECKPOINT } });
  const opening = launches(page);
  await page.goto('/');
  await expect.poll(() => opening.includes(PONY)).toBe(true);
  expect(opening).toEqual([MOON, PONY]);
  await page.locator('.fury-start .fury-daily').click();
  await expect.poll(() => opening.includes(SKY)).toBe(true);
  await page.getByRole('dialog').locator('.fury-play').click();
  await runPlaying(page);
  expect((await furyState(page)).seed).toBe(hashSeed('fury-daily:2040-06-10'));
  expect(opening.sort()).toEqual([SKY, PONY, FARM, MOON]);
});

test('a data-saving title waits for Play before requesting any Farm opening files', async ({
  page,
  context,
}) => {
  await prepare(context, { boot: { seed: 11 } });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', {
      value: { saveData: true },
    });
  });
  const opening = launches(page);
  await page.goto('/');
  await expect(page.locator('.fury-start .fury-play')).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(opening).toEqual([]);
  await startRun(page);
  expect(opening.sort()).toEqual([SKY, PONY, FARM]);
});
