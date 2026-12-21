import { test, type Page } from '@playwright/test';
import { createFury } from '../../../src/sim/sim';
import {
  expect,
  prepare,
  runPlaying,
  seekTick,
  startRun,
  storedFury,
  titleBook,
} from '../fury-fixtures';

const TOUR = /\/assets\/tour-[\w-]+\.js(?:\?|$)/;
const BOOK = /\/assets\/handbook-[\w-]+\.js(?:\?|$)/;
const PRACTICE = /\/assets\/practice-[\w-]+\.js(?:\?|$)/;

async function openOffline(page: Page, files: string[]) {
  await page.context().setOffline(true);
  files.length = 0;
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Moves', exact: true }).click();
}

async function takeSix(page: Page) {
  const book = page.getByRole('dialog', { name: 'Moves' });
  await book.getByRole('button', { name: /^All [0-9]+$/ }).click();
  const pages = book.getByRole('list', { name: 'All moves' });
  await pages.getByRole('button').nth(5).click();
  await book.getByRole('button', { name: 'Practice' }).click();
  return page.getByRole('dialog', { name: 'Practice' });
}

async function showDoor(page: Page, stop: number) {
  const run = { ...createFury({ seed: 11 }).checkpoint, stop };
  await prepare(page.context(), {
    save: { run, tutorialDone: true },
    boot: { hold: true },
  });
  await page.goto('/');
  const keep = page.getByRole('button', { name: /Keep kicking/ });
  await expect(keep).toBeVisible();
  return keep;
}

for (const [stop, script, missing] of [
  [17, BOOK, 'the POWER book'],
  [17, PRACTICE, 'rehearsal code'],
  [36, TOUR, 'the later cast'],
] as const) {
  test(`level ${stop + 1} reaches the arena with ${missing} offline`, async ({
    page,
  }) => {
    const attempts: string[] = [];
    await page.route(script, (route) => {
      attempts.push(route.request().url());
      return route.abort('failed');
    });
    await (await showDoor(page, stop)).click();
    await runPlaying(page);
    await seekTick(page, 5);
    expect(attempts).toEqual([]);
  });
}

for (const [stop, script, award] of [
  [18, BOOK, 'first award books its move guide'],
  [18, PRACTICE, 'first award books its rehearsal room'],
  [39, TOUR, 'sixth award books its new actors'],
] as const) {
  test(`the ${award} before the first kick and recovers the same level after a lost script`, async ({
    page,
  }) => {
    let lost = true;
    const attempts: string[] = [];
    await page.route(script, (route) => {
      attempts.push(route.request().url());
      return lost ? route.abort('failed') : route.continue();
    });
    const keep = await showDoor(page, stop);
    expect(attempts).toEqual([]);
    const save = await storedFury(page);
    await keep.click();
    const retry = page.getByRole('button', { name: 'Try again', exact: true });
    await expect(retry).toBeFocused();
    expect(await storedFury(page)).toBe(save);
    expect(attempts).toHaveLength(1);
    lost = false;
    await retry.click();
    await runPlaying(page);
    await seekTick(page, 5);
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
    expect(attempts).toHaveLength(2);
  });
}

test('a lost title book recovers by keyboard and supplies the paused game without another request', async ({
  page,
}) => {
  const files: string[] = [];
  page.on('request', (req) => files.push(req.url()));
  let lost = true;
  await page.route(BOOK, (route) =>
    lost ? route.abort('failed') : route.continue(),
  );
  const entry = await titleBook(page);
  const before = await storedFury(page);
  expect(files.filter((path) => BOOK.test(path))).toEqual([]);
  await entry.press('Enter');
  const retry = page.getByRole('button', { name: 'Try again', exact: true });
  await expect(retry).toBeFocused();
  expect(files.filter((path) => BOOK.test(path))).toHaveLength(1);
  expect(await storedFury(page)).toBe(before);
  lost = false;
  await page.keyboard.press('Enter');
  const book = page.getByRole('dialog', { name: 'Moves', exact: true });
  await expect(book.getByRole('button', { name: 'All 50' })).toBeVisible();
  expect(
    files.filter((path) =>
      /\/assets\/(?:arena|pixi|session|practice)-/.test(path),
    ),
  ).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(entry).toBeFocused();
  await page.getByRole('button', { name: /Keep kicking/ }).click();
  await runPlaying(page);
  await seekTick(page, 5);
  expect(files.filter((path) => BOOK.test(path))).toHaveLength(2);
  await openOffline(page, files);
  await expect(book.getByRole('button', { name: 'All 50' })).toBeVisible();
  expect(files).toEqual([]);
  expect(await storedFury(page)).toBe(before);
});

test('a missing shared diagram offers one safe reload and restores access to Moves from the saved title', async ({
  page,
}) => {
  const diagram = /\/assets\/technique-[\w-]+\.js(?:\?|$)/;
  const failures: string[] = [];
  page.on('pageerror', (error) => failures.push(error.message));
  await page.route(diagram, (route) => route.abort('failed'));
  const entry = await titleBook(page);
  const before = await storedFury(page);
  expect(JSON.parse(before ?? '{}')).toMatchObject({
    data: { run: { stop: 196 } },
  });
  await entry.press('Enter');
  const retry = page.getByRole('button', { name: 'Try again', exact: true });
  await expect(retry).toBeFocused();
  await retry.press('Enter');
  const reload = page.getByRole('button', { name: 'Reload game', exact: true });
  await expect(reload).toBeFocused();
  expect(await storedFury(page)).toBe(before);
  await page.unroute(diagram);
  // The old title stays visible behind the dialog until the new document commits.
  await Promise.all([
    page.waitForEvent('domcontentloaded'),
    reload.press('Enter'),
  ]);
  await expect(entry).toBeVisible();
  expect(await storedFury(page)).toBe(before);
  await entry.click();
  await expect(
    page.getByRole('button', { name: 'All 50', exact: true }),
  ).toBeVisible();
  expect(failures).toEqual([]);
});

test('a paused six-move book rehearses offline without fetching a script or a picture', async ({
  page,
}) => {
  const files: string[] = [];
  page.on('request', (request) => files.push(request.url()));
  await (await showDoor(page, 40)).click();
  await runPlaying(page);
  await seekTick(page, 6);
  expect(files.filter((path) => TOUR.test(path))).toHaveLength(1);
  expect(files.filter((path) => PRACTICE.test(path))).toHaveLength(1);
  expect(files.filter((path) => BOOK.test(path))).toHaveLength(1);
  const before = await storedFury(page);
  await openOffline(page, files);
  const floor = await takeSix(page);
  await expect(floor.locator('.fury-practice-window')).toBeVisible();
  expect(files).toEqual([]);
  expect(await storedFury(page)).toBe(before);
});

async function holdFirstDrill(
  page: Page,
  result: 'fail' | 'arrive',
  module = PRACTICE,
) {
  const attempts: string[] = [];
  let release = () => {};
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(module, async (route) => {
    attempts.push(route.request().url());
    if (attempts.length > 1) return route.continue();
    await pending;
    return result === 'fail' ? route.abort('failed') : route.continue();
  });
  return { attempts, release };
}

async function leavePendingDrill(page: Page, attempts: string[]) {
  const keep = await showDoor(page, 19);
  const save = await storedFury(page);
  const practice = page
    .getByRole('dialog', { name: 'Moves' })
    .getByRole('button', { name: 'Practice' });
  const floor = page.getByRole('dialog', { name: 'Practice' });
  await page.getByRole('button', { name: 'Moves', exact: true }).click();
  await expect(practice).toBeFocused();
  expect(attempts).toEqual([]);
  await practice.click();
  await expect.poll(() => attempts.length).toBe(1);
  await expect(floor).toContainText('Setting up the ring');
  await page.keyboard.press('Escape');
  await expect(practice).toBeFocused();
  return { keep, save, practice, floor };
}

for (const [name, module] of [
  ['drill', PRACTICE],
  ['renderer', /\/assets\/pixi-[\w-]+\.js/],
] as const) {
  test(`a late ${name} script after leaving Moves cannot dress the stage or fetch its court during level one`, async ({
    page,
  }) => {
    const { attempts, release } = await holdFirstDrill(page, 'arrive', module);
    const court: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/stunt-court.webp'))
        court.push(request.url());
    });
    try {
      const { save, floor } = await leavePendingDrill(page, attempts);
      await page.keyboard.press('Escape');
      const free = page.getByRole('button', { name: 'Free Play', exact: true });
      await free.click();
      const arrived = page.waitForResponse(module);
      release();
      await (await arrived).finished();
      await startRun(page, 'Play level 1');
      await seekTick(page, 5);
      await expect(floor).toHaveCount(0);
      await expect(page.locator('.fury-canvas canvas')).toHaveCount(1);
      expect(attempts).toHaveLength(1);
      expect(court).toEqual([]);
      expect(await storedFury(page)).toBe(save);
    } finally {
      release();
    }
  });
}

test('a canceled title drill shares its pending script with the next attempt and Retry supplies the arena', async ({
  page,
}) => {
  const { attempts, release } = await holdFirstDrill(page, 'fail');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    const { keep, save, practice, floor } = await leavePendingDrill(
      page,
      attempts,
    );
    await practice.click();
    await expect(floor).toContainText('Setting up the ring');
    expect(attempts).toHaveLength(1);
    release();
    const retry = floor.getByRole('button', { name: 'Try again' });
    await expect(retry).toBeFocused();
    await retry.click();
    await expect(floor.getByRole('heading')).toHaveText('Contempt of Hoof');
    await page.keyboard.press('Escape');
    await expect(practice).toBeFocused();
    await page.keyboard.press('Escape');
    expect(await storedFury(page)).toBe(save);
    await keep.click();
    await runPlaying(page);
    expect(attempts).toHaveLength(2);
    expect(errors).toEqual([]);
  } finally {
    release();
  }
});

test('a failed title rehearsal opens the same move on retry without starting an arena', async ({
  page,
}) => {
  let lost = true;
  const files: string[] = [];
  page.on('request', (request) => files.push(request.url()));
  await page.route(TOUR, (route) =>
    lost ? route.abort('failed') : route.continue(),
  );
  await (await titleBook(page)).click();
  expect(files.filter((path) => TOUR.test(path))).toHaveLength(0);
  const floor = await takeSix(page);
  const again = floor.getByRole('button', { name: 'Try again' });
  await expect(again).toBeVisible();
  lost = false;
  await again.click();
  await expect(floor.locator('.fury-practice-window')).toBeVisible();
  expect(files.filter((path) => TOUR.test(path))).toHaveLength(2);
  expect(files.filter((path) => path.includes('/assets/session-'))).toEqual([]);
});

test('a second missing cast offers a keyboard reload only on the title and never spends a saved run', async ({
  page,
}) => {
  const failures: string[] = [];
  page.on('pageerror', (error) => failures.push(error.message));
  await page.route(TOUR, (route) => route.abort('failed'));
  const moves = await titleBook(page);
  const saved = await storedFury(page);
  await moves.click();
  const studio = await takeSix(page);
  const tryAgain = studio.getByRole('button', { name: 'Try again' });
  await expect(tryAgain).toBeFocused();
  await page.keyboard.press('Enter');
  const reload = studio.getByRole('button', { name: 'Reload game' });
  await expect(reload).toBeFocused();
  await page.keyboard.press('Escape');
  const book = page.getByRole('dialog', { name: 'Moves' });
  await expect(book.getByRole('button', { name: 'Practice' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(moves).toBeVisible();
  expect(await storedFury(page)).toBe(saved);
  expect(failures).toEqual([]);
});
