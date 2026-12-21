import { test, type Page } from '@playwright/test';
import { createFury } from '../../../src/sim/sim';
import {
  expect,
  prepare,
  runPlaying,
  seekTick,
  storedFury,
  titleBook,
} from '../fury-fixtures';

const TOUR = /\/assets\/tour-[\w-]+\.js(?:\?|$)/;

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

test('the first five moves can reach the arena with the later cast offline', async ({
  page,
}) => {
  const attempts: string[] = [];
  await page.route(TOUR, (route) => {
    attempts.push(route.request().url());
    return route.abort('failed');
  });
  await (await showDoor(page, 36)).click();
  await runPlaying(page);
  await seekTick(page, 5);
  expect(attempts).toEqual([]);
});

test('the sixth award books its new actors before the first kick and recovers the same level after a lost script', async ({
  page,
}) => {
  let lost = true;
  const attempts: string[] = [];
  await page.route(TOUR, (route) => {
    attempts.push(route.request().url());
    return lost ? route.abort('failed') : route.continue();
  });
  const keep = await showDoor(page, 39);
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

test('a paused six-move book rehearses offline without fetching a script or a picture', async ({
  page,
  context,
}) => {
  const files: string[] = [];
  page.on('request', (request) => files.push(request.url()));
  await (await showDoor(page, 40)).click();
  await runPlaying(page);
  await seekTick(page, 6);
  expect(files.filter((path) => TOUR.test(path))).toHaveLength(1);
  const before = await storedFury(page);
  await context.setOffline(true);
  files.length = 0;
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Moves', exact: true }).click();
  const floor = await takeSix(page);
  await expect(floor.locator('.fury-practice-window')).toBeVisible();
  expect(files).toEqual([]);
  expect(await storedFury(page)).toBe(before);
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
