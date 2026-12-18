import { expect, type Page, test } from '@playwright/test';
import { callFixture } from './harness.ts';

/** The host/raf fixture's `name`, called with JSON `args`. */
function raf(page: Page, name: string, ...args: unknown[]): Promise<unknown> {
  return callFixture(page, name, ...args);
}

test('the host runs one requestAnimationFrame callback per display frame, Pixi none of its own, and none while a pagehide hides the page', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/tooling/e2e/harness.html?fixture=host%2Fraf');
  await expect(page.locator('html')).toHaveAttribute('data-harness', 'ready');
  await expect.poll(() => raf(page, 'status')).toEqual({ kind: 'running' });
  const before = Number(await raf(page, 'wait', 1));
  const after = Number(await raf(page, 'wait', 30));
  expect(after - before).toBeGreaterThanOrEqual(29);
  expect(after - before).toBeLessThanOrEqual(31);
  const { callbacks, frames } = Object(await raf(page, 'counted'));
  expect(callbacks).toBeGreaterThanOrEqual(after);
  expect(frames).toBe(callbacks);
  expect(await raf(page, 'kiln')).toMatch(/^[0-9a-f]{16}$/);
  await page.evaluate(() =>
    window.dispatchEvent(
      new PageTransitionEvent('pagehide', { persisted: true }),
    ),
  );
  const hidden = Number(await raf(page, 'wait', 2));
  expect(await raf(page, 'wait', 20)).toBe(hidden);
  expect(await raf(page, 'status')).toEqual({
    kind: 'paused',
    reasons: ['hidden'],
  });
  await page.evaluate(() =>
    window.dispatchEvent(
      new PageTransitionEvent('pageshow', { persisted: true }),
    ),
  );
  expect(Number(await raf(page, 'wait', 10))).toBeGreaterThan(hidden);
  expect(await raf(page, 'status')).toEqual({
    kind: 'paused',
    reasons: ['hidden'],
  });
  expect(errors).toEqual([]);
});
