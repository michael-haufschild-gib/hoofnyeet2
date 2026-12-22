import { test, type Page } from '@playwright/test';
import { defaultFurySave } from '../../../src/save/save';
import { createFury } from '../../../src/sim/sim';
import {
  expect,
  openSavedTitle,
  furyState,
  prepare,
  runPlaying,
  startRun,
  storedFury,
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

async function holdOpening(page: Page, path: string) {
  let release = () => {};
  const arrived = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    (url) => url.pathname === path,
    async (route) => {
      await arrived;
      await route.continue();
    },
  );
  return release;
}

function moonPostcard(page: Page) {
  const pictures: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (/^\/arcade\/(cards|post)\/moon\.webp$/.test(path)) pictures.push(path);
  });
  return pictures;
}

for (const shape of ['wide', 'portrait']) {
  test(`a ${shape} returning title transfers the in-flight Moon loop to Continue once and leaves Farm alone`, async ({
    page,
    context,
  }) => {
    await prepare(context, { save: { tutorialDone: true, run: CHECKPOINT } });
    const opening = launches(page);
    const cards = moonPostcard(page);
    if (shape === 'portrait')
      await page.setViewportSize({ width: 390, height: 844 });
    const release = await holdOpening(page, MOON);
    try {
      await page.goto('/');
      await expect.poll(() => opening.includes(MOON)).toBe(true);
      if (shape === 'portrait') expect(cards).toEqual([]);
      await page.locator('.fury-start .fury-play').click();
      await expect(page.locator('.fury-title')).toHaveCount(0);
    } finally {
      release();
    }
    await runPlaying(page);
    expect((await furyState(page)).checkpoint).toEqual(CHECKPOINT);
    expect(opening.sort()).toEqual([PONY, MOON]);
  });
}

async function watchFarm(page: Page) {
  await page.getByRole('button', { name: 'I wanna watch' }).click();
  await page
    .getByRole('button', { name: 'Watch level 1', exact: true })
    .click();
}

test('I wanna watch takes the warm Farm preview once even when Buttercup is still downloading', async ({
  page,
  context,
}) => {
  await prepare(context, { boot: { seed: 11 }, save: { tutorialDone: true } });
  const opening = launches(page);
  const release = await holdOpening(page, PONY);
  try {
    await page.goto('/');
    await expect.poll(() => opening.includes(PONY)).toBe(true);
    await watchFarm(page);
    await expect(
      page.getByRole('button', { name: 'Stop', exact: true }),
    ).toBeVisible();
  } finally {
    release();
  }
  await runPlaying(page);
  expect(await furyState(page)).toMatchObject({
    seed: 11,
    stop: 0,
    tutorial: false,
  });
  expect(opening.sort()).toEqual([SKY, PONY, FARM]);
});

test('I wanna watch retries a missing broadcast on the selected level and keeps the campaign untouched', async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await prepare(context, {
    save: { tutorialDone: true, run: CHECKPOINT },
    boot: { seed: 11, hold: true },
  });
  const script = '**/assets/broadcast-*.js*';
  await page.route(script, (route) => route.abort('failed'));
  await page.goto('/');
  await expect(
    page.getByRole('button', { name: /Keep kicking/ }),
  ).toBeVisible();
  const saved = await storedFury(page);
  await watchFarm(page);
  await expect(page.getByRole('button', { name: 'Try again' })).toBeFocused();
  expect(await storedFury(page)).toBe(saved);
  await page.unroute(script);
  await page.keyboard.press('Enter');
  await runPlaying(page);
  expect(await furyState(page)).toMatchObject({
    seed: 11,
    stop: 0,
    tutorial: false,
    perks: [],
  });
  await expect(page.locator('.fury-canvas canvas')).toHaveCount(1);
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(
    page.getByRole('button', { name: /Keep kicking.*level 5/ }),
  ).toBeVisible();
  expect(await storedFury(page)).toBe(saved);
  expect(errors).toEqual([]);
});

test('the Free Play guide switches a saved Moon opening to Farm without fetching the pony twice', async ({
  page,
  context,
}) => {
  await prepare(context, {
    save: { tutorialDone: true, run: CHECKPOINT },
    boot: { seed: 11 },
  });
  const opening = launches(page);
  await page.goto('/');
  await expect.poll(() => opening.includes(PONY)).toBe(true);
  expect(opening).toEqual([MOON, PONY]);
  await page.getByRole('button', { name: 'Free Play', exact: true }).click();
  const picker = page.getByRole('dialog', { name: 'Free Play', exact: true });
  await picker
    .getByRole('button', { name: 'Play level 1', exact: true })
    .click();
  const guide = page.getByRole('dialog', { name: 'Controls' });
  await expect(guide).toBeVisible();
  await expect.poll(() => opening.includes(SKY)).toBe(true);
  await guide.getByRole('button', { name: 'Play', exact: true }).click();
  await runPlaying(page);
  expect(await furyState(page)).toMatchObject({
    seed: 11,
    stop: 0,
    tutorial: false,
    perks: [],
  });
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
  const renderer: string[] = [];
  page.on('request', (request) => {
    if (/\/assets\/pixi-/.test(request.url())) renderer.push(request.url());
  });
  const opening = launches(page);
  await page.goto('/');
  await expect(page.locator('.fury-start .fury-play')).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(opening).toEqual([]);
  expect(renderer).toEqual([]);
  await startRun(page);
  expect(renderer).toHaveLength(1);
  expect(opening.sort()).toEqual([SKY, PONY, FARM]);
});

test('a portrait return names the booked venue, unspent kicks and real AUTO floor before rotating into the postcard', async ({
  page,
  context,
}) => {
  const run = {
    ...createFury({ seed: 48, perks: ['rocket'] }).checkpoint,
    stop: 4,
    tally: {
      ...CHECKPOINT.tally,
      hits: 63,
      kills: 46,
      bosses: 4,
      lastSpecial: { atHit: 60, uses: 3 },
    },
    auto: 0.25,
  };
  await page.setViewportSize({ width: 320, height: 568 });
  await prepare(context, { boot: { hold: true } });
  const pictures = moonPostcard(page);
  await openSavedTitle(page, {
    ...defaultFurySave(),
    tutorialDone: true,
    run,
    bestWorlds: 23,
  });
  const pitch = page.locator('.fury-pitch');
  await expect(pitch).toContainText('Cheese Moon');
  await expect(pitch).toContainText('SPECIAL 3/5');
  await expect(pitch).toContainText('AUTO 50%');
  await expect(pitch).toBeInViewport({ ratio: 1 });
  await expect(page.getByText('Best level', { exact: true })).toBeVisible();
  expect(pictures).toEqual([]);
  await page.setViewportSize({ width: 1280, height: 720 });
  const poster = page.locator('.fury-postcard');
  await expect(poster).toBeVisible();
  await expect(poster).toContainText('Cheese Moon');
  await expect(pitch).toContainText('46 counts of hoofslaughter');
  expect(pictures.sort()).toEqual([
    '/arcade/cards/moon.webp',
    '/arcade/post/moon.webp',
  ]);
  await page.getByRole('button', { name: /Keep kicking.*level 5/ }).click();
  await runPlaying(page);
  expect((await furyState(page)).meter.meter).toBe(0.5);
});

test('a missing cast keeps the venue legible and both banks intact through a failed launch and retry', async ({
  page,
  context,
}) => {
  const run = {
    ...CHECKPOINT,
    auto: { weapon: 'sun' as const, copy: false },
    tally: { ...CHECKPOINT.tally, hits: 37, kills: 32, bosses: 4 },
  };
  await prepare(context, { boot: { hold: true } });
  await page.setViewportSize({ width: 1280, height: 720 });
  const cast = '**/arcade/post/moon.webp*';
  await page.route(cast, (route) => route.abort());
  await openSavedTitle(page, { ...defaultFurySave(), tutorialDone: true, run });
  const pitch = page.locator('.fury-pitch');
  await expect(pitch).toContainText('SPECIAL full');
  await expect(pitch).toContainText('AUTO THE SUN');
  await expect(pitch.getByText('Cheese Moon', { exact: false })).toBeVisible();
  await expect(page.locator('.fury-postcard')).not.toBeVisible();
  await page.getByRole('button', { name: /Keep kicking.*level 5/ }).click();
  // The cast is optional on the postcard, required for the brawl.
  const tryAgain = page.getByRole('button', { name: 'Try again' });
  await expect(tryAgain).toBeVisible();
  await page.unroute(cast);
  await tryAgain.click();
  await runPlaying(page);
  const state = await furyState(page);
  expect(state.stop).toBe(4);
  expect(state.tally.hits).toBe(37);
  expect(state.meter).toMatchObject({
    armed: true,
    weapon: 'sun',
  });
});

test('a long career keeps every title figure on one line above thumb controls on short screens', async ({
  page,
  context,
}) => {
  await prepare(context, { boot: { hold: true } });
  await page.setViewportSize({ width: 568, height: 320 });
  await openSavedTitle(page, {
    ...defaultFurySave(),
    tutorialDone: true,
    run: { ...CHECKPOINT, stop: 119 },
    best: 275321840,
    bestCombo: 1375,
    bestWorlds: 119,
    kills: 927542,
  });
  const records = page.locator('.fury-title .fury-records');
  await expect(records.locator('dd')).toHaveText([
    '275,321,840',
    '1,375',
    '120',
    '927,542',
  ]);
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [
    [568, 320],
    [520, 320],
    [620, 354],
    [667, 375],
    [768, 395],
    [320, 480],
    [430, 435],
    [901, 540],
    [1024, 600],
    [1280, 720],
  ] as const) {
    await page.setViewportSize({ width, height });
    const overflow = await records.locator('dt,dd').evaluateAll((items) =>
      items
        .filter((item) => {
          const line = parseFloat(getComputedStyle(item).lineHeight);
          const parent = item.parentElement;
          return (
            item.clientHeight > line + 1 ||
            item.scrollWidth > item.clientWidth + 1 ||
            (parent && parent.scrollWidth > parent.clientWidth + 1)
          );
        })
        .map((item) => item.textContent),
    );
    expect(overflow, width + '×' + height).toEqual([]);
    await expect(page.getByRole('button', { name: 'Moves' })).toBeInViewport({
      ratio: 1,
    });
    await expect(
      page.getByRole('button', { name: 'Free Play', exact: true }),
    ).toBeInViewport({ ratio: 1 });
  }
});
