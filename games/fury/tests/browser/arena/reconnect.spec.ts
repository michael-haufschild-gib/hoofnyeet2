import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from '@playwright/test';
import { defaultFurySave } from '../../../src/save/save';
import {
  storedFury,
  openSavedTitle,
  FIFTH_LEVEL,
  expect,
} from '../fury-fixtures';
test('a failed shell offers a script-free reload that restores the opening screen', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const scripts = /\.js(?:\?|$)/;
  await page.route(scripts, (route) => route.abort('failed'));
  await page.goto('/?return=1');
  const link = page.getByRole('link', { name: 'Reload game' });
  await expect(link).toBeVisible();
  const address = page.url();
  await page.unroute(scripts);
  await link.click();
  await expect(
    page.getByRole('button', { name: 'Start kicking' }),
  ).toBeVisible();
  await expect(link).toHaveCount(0);
  expect(page.url()).toBe(address);
});

test('a missing game module keeps the retry screen offline and reopens the saved level after reconnection', async ({
  page,
}) => {
  const shell = readFileSync(
    join(process.env.E2E_OUT_DIR ?? 'dist-e2e', 'index.html'),
    'utf8',
  );
  const scripts = /\.js(?:\?|$)/;
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const missing = new Set<string>();
  await page.route(scripts, (route) => {
    const url = route.request().url();
    if (shell.includes(new URL(url).pathname)) return route.continue();
    missing.add(url);
    return route.abort('failed');
  });
  await openSavedTitle(page, {
    ...defaultFurySave(),
    tutorialDone: true,
    run: FIFTH_LEVEL,
  });
  const retry = page.getByRole('button', { name: 'Reload game' });
  await expect(retry).toBeFocused();
  const save = await storedFury(page);
  expect(JSON.parse(save ?? '{}')).toMatchObject({
    data: { run: FIFTH_LEVEL },
  });
  expect(missing.size).toBeGreaterThan(0);
  await retry.click();
  await expect(page.getByRole('alert')).toContainText('Still offline');
  await expect(retry).toBeFocused();
  expect(await storedFury(page)).toBe(save);
  await page.unroute(scripts);
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('button', { name: /Keep kicking.*level 5/ }),
  ).toBeVisible();
  expect(await storedFury(page)).toBe(save);
  expect(errors).toEqual([]);
});

test('a missing stylesheet leaves a keyboard retry that restores the title at the same address', async ({
  page,
}) => {
  const styles = '**/*.css';
  const errors: string[] = [];
  page.on('pageerror', (reason) => errors.push(reason.message));
  await page.route(styles, (route) => route.abort('failed'));
  await page.goto('/?return=1#campaign');
  const url = page.url();
  const retry = page.getByRole('button', { name: 'Reload game' });
  await expect(page.getByRole('alert')).toContainText('couldn’t load');
  await expect(retry).toBeFocused();
  expect(
    await retry.evaluate((button) =>
      ['Enter', ' '].map((key) =>
        button.dispatchEvent(
          new KeyboardEvent('keydown', {
            key,
            repeat: true,
            bubbles: true,
            cancelable: true,
          }),
        ),
      ),
    ),
  ).toEqual([false, false]);
  await page.unroute(styles);
  await page.keyboard.press('Enter');
  await expect(page.locator('.fury-title')).toHaveCSS('display', 'flex');
  expect(page.url()).toBe(url);
  expect(errors).toEqual([]);
});
