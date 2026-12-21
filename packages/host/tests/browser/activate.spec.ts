import { expect, test } from '@playwright/test';
import { callFixture } from './harness.ts';

test('a missing player shader module leaves the title usable and two selectors share one canvas after retry', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/tooling/e2e/harness.html?fixture=host%2Factivate');
  await expect(page.locator('html')).toHaveAttribute('data-harness', 'ready');
  expect(await callFixture(page, 'status')).toEqual({
    attempts: 0,
    waiting: true,
    canvases: 0,
  });
  expect(await callFixture(page, 'start')).toBe(true);
  expect(await callFixture(page, 'status')).toEqual({
    attempts: 1,
    waiting: true,
    canvases: 0,
  });
  expect(await callFixture(page, 'settle', false)).toEqual({
    attempts: 1,
    waiting: true,
    canvases: 0,
    answer: 'Bindings unavailable',
  });
  expect(await callFixture(page, 'start')).toBe(true);
  expect(await callFixture(page, 'settle', true)).toEqual({
    attempts: 2,
    waiting: false,
    canvases: 1,
    answer: 'ready',
  });
  expect(await callFixture(page, 'close')).toBe(0);
  expect(errors).toEqual([]);
});
