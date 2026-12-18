import type { Page } from '@playwright/test';

/** Calls `name` on the mounted fixture's handle (window.__kilnHarness.call) with JSON `args`; resolves to its JSON result. */
export function callFixture(
  page: Page,
  name: string,
  ...args: unknown[]
): Promise<unknown> {
  return page.evaluate(
    async ({ method, given }) => {
      const harness: unknown = Reflect.get(window, '__kilnHarness');
      if (typeof harness !== 'object' || harness === null)
        throw new Error('no e2e harness on the page');
      return await Reflect.apply(Reflect.get(harness, 'call'), harness, [
        method,
        given,
      ]);
    },
    { method: name, given: args },
  );
}
