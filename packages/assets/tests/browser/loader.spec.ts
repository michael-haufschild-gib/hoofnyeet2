import { expect, type Page, test } from '@playwright/test';

/** Opens the assets/loader fixture in the e2e harness; throws unless it mounted. */
async function openLoader(page: Page): Promise<void> {
  await page.goto('/tooling/e2e/harness.html?fixture=assets%2Floader');
  await expect(page.locator('html')).toHaveAttribute('data-harness', 'ready');
}

/** What the fixture handle's `name` resolves to in the page. */
function call(page: Page, name: string): Promise<unknown> {
  return page.evaluate(async (method) => {
    const harness: unknown = Reflect.get(window, '__kilnHarness');
    const run: unknown = harness && Reflect.get(harness, 'call');
    if (typeof run !== 'function')
      throw new Error('no e2e harness on this page');
    return Reflect.apply(run, harness, [method, []]);
  }, name);
}

test('webMedia in the page decodes the shipped WebP and AVIF at their sizes, keeps a sound encoded and registers its font face', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await openLoader(page);
  expect(await call(page, 'load')).toEqual({
    outcome: 'loaded',
    loaded: ['faces', 'wordmark', 'coin', 'farm', 'probe'],
    faces: [576, 384],
    wordmark: [816, 628],
    coinBytes: 5477,
    face: ['700', 'loaded'],
  });
  expect(errors).toEqual([]);
});

test('a bitmap the render host closes reads as not held, and redecode makes it again from the kept bytes', async ({
  page,
}) => {
  await openLoader(page);
  await call(page, 'load');
  expect(await call(page, 'redecode')).toEqual({
    closed: null,
    again: [576, 384],
    held: true,
  });
});

test('decodeAudioData on decodableCopy leaves the loader bytes whole, so a sound decodes twice to the same length', async ({
  page,
}) => {
  await openLoader(page);
  await call(page, 'load');
  const lengths = await call(page, 'decode');
  const tagBlind = { coin: 25 * 576, farm: 1150 * 1152 };
  const gapless = { coin: 13_230, farm: 1_323_000 };
  for (const id of ['coin', 'farm'] as const) {
    const [first, second, bytes] =
      (lengths as Record<string, number[]>)[id] ?? [];
    expect([second, bytes]).toEqual([first, id === 'coin' ? 5477 : 360_847]);
    expect([tagBlind[id], gapless[id]]).toContain(first);
  }
  test.info().annotations.push({
    type: 'decoded lengths',
    description: JSON.stringify(lengths),
  });
});

test('a picture url the preview server answers with its HTML fallback fails to decode on all three attempts, and load resolves its report', async ({
  page,
}) => {
  await openLoader(page);
  const { outcome, failed } = (await call(page, 'missing')) as {
    outcome: string;
    failed: {
      id: string;
      url: string;
      reason: string;
      status: number;
      attempts: number;
    }[];
  };
  expect(outcome).toBe('failed');
  expect(
    failed.map(({ id, url, reason, status, attempts }) => ({
      id,
      url,
      reason,
      status,
      attempts,
    })),
  ).toEqual([
    {
      id: 'ghost',
      url: '/arcade/kiln-missing.webp',
      reason: 'decode',
      status: 0,
      attempts: 3,
    },
  ]);
});

test('webMedia().addFont aborted while its face loads rejects with an AbortError and adds no face to document.fonts', async ({
  page,
}) => {
  await openLoader(page);
  expect(await call(page, 'abortedFont')).toEqual({
    settled: 'AbortError',
    faces: 0,
  });
});
