import { expect, test } from '@playwright/test';
import { fixture, openPlatformPage, settled } from './page.ts';

test('a host overlay freezes an open level picker through a held arrow, a click and Escape, then restores its focus', async ({
  page,
}) => {
  await page.goto('/tooling/e2e/harness.html?fixture=platform%2Fcover');
  await settled(page);
  await fixture(page, 'open');
  const input = page.locator('input');
  await expect(input).toBeFocused();
  const button = await page
    .getByRole('button', { name: 'Up a level' })
    .boundingBox();
  if (!button) throw new Error('The overlay test button is missing');
  await page.keyboard.down('ArrowUp');
  await expect(input).toHaveValue('130');
  await fixture(page, 'hide');
  await page.keyboard.down('ArrowUp');
  await page.keyboard.up('ArrowUp');
  await page.mouse.click(
    button.x + button.width / 2,
    button.y + button.height / 2,
  );
  await page.keyboard.press('Escape');
  await page.keyboard.press('KeyF');
  await fixture(page, 'show');
  await expect(input).toHaveValue('130');
  await expect(input).toBeFocused();
  await expect(page.locator('dialog')).toHaveCount(1);
  expect(await fixture(page, 'moves')).toEqual([]);
  await page.getByRole('button', { name: 'Up a level' }).click();
  await expect(input).toHaveValue('131');
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog')).not.toHaveAttribute('open', '');
  await page.keyboard.press('KeyF');
  expect(await fixture(page, 'moves')).toContain('L');
});

test('a dialog opened under the overlay stays inert until teardown and gets its original dismissal policy back', async ({
  page,
}) => {
  await page.goto('/tooling/e2e/harness.html?fixture=platform%2Fcover');
  await settled(page);
  const dialog = page.locator('dialog');
  await dialog.evaluate((el) => el.setAttribute('closedby', 'closerequest'));
  await fixture(page, 'hide');
  await fixture(page, 'open');
  await expect(dialog).toHaveAttribute('closedby', 'none');
  await expect(dialog).toHaveJSProperty('inert', true);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveJSProperty('open', true);
  await fixture(page, 'dispose');
  await expect(dialog).toHaveAttribute('closedby', 'closerequest');
  await expect(dialog).toHaveJSProperty('inert', false);
  await expect(page.locator('body')).toHaveJSProperty('inert', false);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveJSProperty('open', false);
});

test('pagehide and a back-forward pageshow report pagehide and restored, stop frames meanwhile and let go of held keys', async ({
  page,
}) => {
  await openPlatformPage(page);
  await expect.poll(() => fixture(page, 'frames')).toBeGreaterThan(2);
  await page.keyboard.down('KeyF');
  await page.evaluate(() =>
    window.dispatchEvent(
      new PageTransitionEvent('pagehide', { persisted: true }),
    ),
  );
  const hidden = await fixture(page, 'frames');
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
  expect(await fixture(page, 'frames')).toBe(hidden);
  await page.evaluate(() =>
    window.dispatchEvent(
      new PageTransitionEvent('pageshow', { persisted: true }),
    ),
  );
  await expect
    .poll(() => fixture(page, 'frames'))
    .toBeGreaterThan(Number(hidden));
  await page.evaluate(() =>
    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        code: 'KeyF',
        bubbles: true,
        cancelable: true,
      }),
    ),
  );
  expect(await fixture(page, 'events')).toEqual([
    'gesture keydown',
    'action "L"',
    'life pagehide hidden',
    'life restored visible',
    'gesture keydown',
    'action "L"',
  ]);
  await page.keyboard.up('KeyF');
});

test('a save write still waiting for its quiet time is stored when the page is left, and found there on coming back', async ({
  page,
}) => {
  await openPlatformPage(page);
  await page.evaluate(() => localStorage.removeItem('platform-e2e:coins'));
  expect(await fixture(page, 'write', 1)).toBe('ok');
  expect(await fixture(page, 'write', 2)).toBe('ok');
  expect(await fixture(page, 'stored')).toBe('{"version":1,"data":1}');
  await page.goto('about:blank');
  await page.goBack();
  await settled(page);
  expect(await fixture(page, 'stored')).toBe('{"version":1,"data":2}');
});
