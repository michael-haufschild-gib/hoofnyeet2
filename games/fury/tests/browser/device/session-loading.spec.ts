import { defaultFurySave } from '../../../src/save/save';
import { type Page, test } from '@playwright/test';
import {
  FIFTH_LEVEL,
  expect,
  furyState,
  openSavedTitle,
  prepare,
  runPlaying,
  seekTick,
  storedFury,
} from '../fury-fixtures';

const SESSION = /\/assets\/session-[\w-]+\.js(?:\?|$)/;

test('the title works before the fight code arrives and a delayed first arena consumes no held inputs', async ({
  page,
  context,
}) => {
  await prepare(context, {
    save: { tutorialDone: true, run: FIFTH_LEVEL },
    boot: { hold: true, seed: 11 },
  });
  let release = () => {};
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const files: string[] = [];
  await page.route(SESSION, async (route) => {
    files.push(route.request().url());
    await pending;
    await route.continue();
  });
  await page.goto('/');
  const keep = page.getByRole('button', { name: /Keep kicking/ });
  await expect(keep).toBeVisible();
  expect(files).toEqual([]);
  const saved = await storedFury(page);
  try {
    await keep.click();
    await expect.poll(() => files.length).toBe(1);
    await page.keyboard.down('KeyA');
    await expect(page.getByRole('button', { name: 'Pause' })).toHaveCount(0);
    expect(await storedFury(page)).toBe(saved);
  } finally {
    release();
  }
  await runPlaying(page);
  await page.keyboard.up('KeyA');
  await seekTick(page, 2);
  expect(await page.evaluate(() => window.__kiln?.log().inputs)).toEqual([]);
  await page.keyboard.press('KeyD');
  await seekTick(page, 4);
  expect(await page.evaluate(() => window.__kiln?.log().inputs)).toEqual([
    [3, 'R'],
  ]);
  expect((await furyState(page)).stop).toBe(4);
  expect(files).toHaveLength(1);
});

async function missArena(page: Page) {
  const keep = page.getByRole('button', { name: /Keep kicking.*level 5/ });
  await expect(keep).toBeVisible();
  const before = await storedFury(page);
  await keep.click();
  const retry = page.getByRole('button', { name: 'Try again', exact: true });
  await expect(retry).toBeFocused();
  expect(await storedFury(page)).toBe(before);
  return { keep, before };
}

test('one lost arena module can retry the selected checkpoint without a second title or lost progress', async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (failure) => errors.push(failure.message));
  await prepare(context, {
    save: { tutorialDone: true, run: FIFTH_LEVEL },
    boot: { hold: true },
  });
  let offline = true;
  await page.route(SESSION, (route) =>
    offline ? route.abort('failed') : route.continue(),
  );
  await page.goto('/');
  await missArena(page);
  offline = false;
  await page.keyboard.press('Enter');
  await runPlaying(page);
  await seekTick(page, 5);
  expect((await furyState(page)).checkpoint).toEqual(FIFTH_LEVEL);
  await expect(page.locator('.fury-canvas canvas')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('a shared module still missing on retry offers a manual reload and keeps the checkpoint offline', async ({
  page,
}) => {
  let offline = true;
  const pages: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('domcontentloaded', () => {
    if (page.url() !== 'about:blank') pages.push(page.url());
  });
  await page.addInitScript(() => {
    window.__kilnBoot = { hold: true };
  });
  await page.route(/\/assets\/options-[\w-]+\.js/, (route) =>
    offline ? route.abort('failed') : route.continue(),
  );
  await openSavedTitle(page, {
    ...defaultFurySave(),
    tutorialDone: true,
    run: FIFTH_LEVEL,
  });
  const { keep, before } = await missArena(page);
  await page.keyboard.press('Enter');
  const reload = page.getByRole('button', { name: 'Reload game', exact: true });
  await expect(reload).toBeFocused();
  await page.context().setOffline(true);
  await reload.click();
  await expect(page.getByRole('alert')).toContainText('Still offline');
  await expect(reload).toBeFocused();
  expect(pages).toHaveLength(1);
  expect(await storedFury(page)).toBe(before);
  offline = false;
  await page.context().setOffline(false);
  await page.keyboard.press('Enter');
  await expect(keep).toBeVisible();
  expect(pages).toEqual([page.url(), page.url()]);
  expect(await storedFury(page)).toBe(before);
  await keep.click();
  await runPlaying(page);
  await seekTick(page, 4);
  expect((await furyState(page)).checkpoint).toEqual(FIFTH_LEVEL);
  expect(errors).toEqual([]);
});
