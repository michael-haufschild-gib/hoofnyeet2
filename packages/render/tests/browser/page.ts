import { expect, type Page } from '@playwright/test';

/** Opens the render/host fixture in the e2e harness; fails unless it mounted. */
export async function openRender(page: Page): Promise<void> {
  await page.goto('/tooling/e2e/harness.html?fixture=render%2Fhost');
  await expect(page.locator('html')).toHaveAttribute('data-harness', 'ready');
}

/** What the fixture's `name` resolves to in the page, called with JSON `args`. */
export function fixture(
  page: Page,
  name: string,
  ...args: unknown[]
): Promise<unknown> {
  return page.evaluate(
    async ({ method, given }) => {
      const kiln: unknown = Reflect.get(window, '__kilnHarness');
      const call: unknown = Reflect.get(Object(kiln), 'call');
      if (typeof call !== 'function')
        throw new Error('the page has no e2e harness to call');
      return await Reflect.apply(call, kiln, [method, given]);
    },
    { method: name, given: args },
  );
}

/** Uncaught page errors from now on. */
export function pageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}
