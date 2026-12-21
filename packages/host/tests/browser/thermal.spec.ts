import { expect, test } from '@playwright/test';
import { callFixture } from './harness.ts';

test.use({
  viewport: { width: 406, height: 844 },
  deviceScaleFactor: 3,
  hasTouch: true,
});
test('a phone heating up during activation fits its first canvas and defers further pressure changes to a presentation', async ({
  page,
}) => {
  await page.goto('/tooling/e2e/harness.html?fixture=host%2Factivate');
  await expect(page.locator('html')).toHaveAttribute('data-harness', 'ready');
  const width = await page.locator('main').evaluate((el) => el.clientWidth);
  expect(await callFixture(page, 'start')).toBe(true);
  await callFixture(page, 'hot');
  expect(await callFixture(page, 'settle', true)).toEqual({
    attempts: 1,
    waiting: false,
    canvases: 1,
    answer: 'ready',
  });
  expect(await callFixture(page, 'critical')).toEqual([
    2,
    Math.round(width * 1.4),
    3,
    width,
    width,
  ]);
  expect(await callFixture(page, 'close')).toBe(0);
});
