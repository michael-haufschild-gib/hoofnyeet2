import type { Page } from '@playwright/test';

/**
 * A spec's side of the e2e harness (tooling/e2e/harness.ts): open a package
 * fixture, call its handle, and collect what went wrong on the page.
 */

/** What the page reported going wrong since watchPage. */
export interface PageTrouble {
  console: string[];
  errors: string[];
  failed: string[];
}

/** Collects console errors, uncaught page errors, failed requests and 4xx or 5xx responses from now on. */
export function watchPage(page: Page): PageTrouble {
  const trouble: PageTrouble = { console: [], errors: [], failed: [] };
  page.on('response', (response) => {
    if (response.status() >= 400)
      trouble.failed.push(`${response.status()} ${response.url()}`);
  });
  page.on('requestfailed', (request) =>
    trouble.failed.push(
      `${request.url()} ${request.failure()?.errorText ?? ''}`,
    ),
  );
  page.on('pageerror', (error) => trouble.errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') trouble.console.push(message.text());
  });
  return trouble;
}

/** The harness state the page publishes: 'loading', 'ready' or 'failed', and why it failed. */
export async function harnessState(
  page: Page,
): Promise<{ state: string; error: string | null; fixtures: string[] }> {
  return page.evaluate(() => {
    const harness: unknown = Reflect.get(window, '__kilnHarness');
    const read = (key: string): unknown =>
      typeof harness === 'object' && harness !== null
        ? Reflect.get(harness, key)
        : undefined;
    const fixtures = read('fixtures');
    const error = read('error');
    const state = read('state');
    return {
      state: typeof state === 'string' ? state : 'missing',
      error: typeof error === 'string' ? error : null,
      fixtures: Array.isArray(fixtures) ? fixtures.map(String) : [],
    };
  });
}

/** Opens the harness on `fixture` ('<package>/<name>') and waits until it has mounted or failed. */
export async function openHarness(page: Page, fixture: string): Promise<void> {
  await page.goto(
    `/tooling/e2e/harness.html?fixture=${encodeURIComponent(fixture)}`,
  );
  await page.waitForFunction(() => {
    const harness: unknown = Reflect.get(window, '__kilnHarness');
    return (
      typeof harness === 'object' &&
      harness !== null &&
      Reflect.get(harness, 'state') !== 'loading'
    );
  });
}

/** Opens `fixture` and throws unless it mounted. */
export async function openFixture(page: Page, fixture: string): Promise<void> {
  await openHarness(page, fixture);
  const { state, error } = await harnessState(page);
  if (state !== 'ready')
    throw new Error(
      `fixture ${fixture} did not mount (${state}): ${error ?? ''}`,
    );
}

/** Calls `name` on the mounted fixture's handle with JSON `args`; resolves to its JSON result. */
export async function callFixture(
  page: Page,
  name: string,
  ...args: unknown[]
): Promise<unknown> {
  return page.evaluate(
    async ([method, given]) => {
      const harness: unknown = Reflect.get(window, '__kilnHarness');
      const call: unknown =
        typeof harness === 'object' && harness !== null
          ? Reflect.get(harness, 'call')
          : undefined;
      if (typeof call !== 'function')
        throw new Error('window.__kilnHarness is missing');
      return await Reflect.apply(call, harness, [method, given]);
    },
    [name, args] as const,
  );
}
