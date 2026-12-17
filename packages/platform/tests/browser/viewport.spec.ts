import { expect, test } from '@playwright/test';
import { fixture, openPlatformPage } from './page.ts';

const NO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };

test('rotating a phone-sized window to landscape and back reaches subscribers once per turn with the new size', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPlatformPage(page);
  const dpr = await page.evaluate(() => window.devicePixelRatio);
  expect(await fixture(page, 'viewport')).toEqual({
    width: 390,
    height: 844,
    dpr,
    safe: NO_INSETS,
  });
  await fixture(page, 'forget');
  await page.setViewportSize({ width: 844, height: 390 });
  const landscape = { width: 844, height: 390, dpr, safe: NO_INSETS };
  await expect.poll(() => fixture(page, 'viewports')).toEqual([landscape]);
  expect(await fixture(page, 'viewport')).toEqual(landscape);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => fixture(page, 'viewports'))
    .toEqual([landscape, { width: 390, height: 844, dpr, safe: NO_INSETS }]);
});

test('the desktop engines report a fine pointer, no touch, no reduced motion and the desktop device class', async ({
  page,
}) => {
  await openPlatformPage(page);
  const device = (await fixture(page, 'device')) as {
    caps: { pointer: string; touchPoints: number; motion: string };
    deviceClass: string;
  };
  expect(device.caps.pointer).toBe('fine');
  expect(device.caps.touchPoints).toBe(0);
  expect(device.caps.motion).toBe('full');
  expect(device.deviceClass).toBe('desktop');
});
