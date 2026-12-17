import type { Page } from '@playwright/test';

/**
 * A spec's side of the platform/page fixture, opened through the e2e
 * harness (tooling/e2e/harness.ts), and what went wrong on the page.
 */

/** Opens the platform/page fixture and waits for the harness to settle; throws unless it mounted. */
export async function openPlatformPage(page: Page): Promise<void> {
  await page.goto('/tooling/e2e/harness.html?fixture=platform%2Fpage');
  await settled(page);
}

/** Waits until the harness on the current page has mounted its fixture or failed; throws on failure. */
export async function settled(page: Page): Promise<void> {
  await page.waitForFunction(
    () => document.documentElement.dataset['harness'] !== undefined,
  );
  const state = await page.evaluate(
    () => document.documentElement.dataset['harness'],
  );
  if (state !== 'ready')
    throw new Error(`the platform/page fixture is ${state}`);
}

/** The fixture handle's `name` called with JSON `args`, its JSON result. */
export function fixture(page: Page, name: string, ...args: unknown[]) {
  return page.evaluate(
    ([method, given]): Promise<unknown> => {
      const harness: unknown = Reflect.get(window, '__kilnHarness');
      if (typeof harness !== 'object' || harness === null)
        throw new Error('the e2e harness is not on this page');
      return Reflect.apply(Reflect.get(harness, 'call'), harness, [
        method,
        given,
      ]);
    },
    [name, args] as const,
  );
}

/** Uncaught page errors and console errors from now on. */
export function pageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}
