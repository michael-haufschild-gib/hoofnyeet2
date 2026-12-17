import { expect, test } from '@playwright/test';
import { fixture, openPlatformPage, settled } from './page.ts';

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
