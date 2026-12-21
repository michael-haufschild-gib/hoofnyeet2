import { test } from '@playwright/test';
import {
  expect,
  FIFTH_LEVEL,
  furyState,
  prepare,
  runPlaying,
  seekTick,
  startRun,
  storedFury,
} from '../fury-fixtures';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

for (const result of ['refuses WebGL', 'throws'] as const) {
  test(`a graphics probe that ${result} releases the failed device before showing recovery`, async ({
    page,
    context,
  }) => {
    await prepare(context, { boot: { hold: true, seed: 11 } });
    await page.addInitScript((mode) => {
      const watching = new Set<ResizeObserver>();
      const observed: number[] = [];
      Reflect.set(window, 'viewportWatches', observed);
      window.ResizeObserver = class extends ResizeObserver {
        override observe(node: Element, options?: ResizeObserverOptions) {
          super.observe(node, options);
          if (!node.isConnected && node.querySelector('[aria-hidden]')) {
            watching.add(this);
            observed.push(watching.size);
          }
        }
        override disconnect() {
          super.disconnect();
          if (watching.delete(this)) observed.push(watching.size);
        }
      };
      const canvas = HTMLCanvasElement.prototype;
      const get: typeof canvas.getContext = Reflect.get(canvas, 'getContext');
      Reflect.set(
        canvas,
        'getContext',
        function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
          if (kind !== 'webgl2' || watching.size === 0)
            return Reflect.apply(get, this, [kind, ...rest]);
          canvas.getContext = get;
          if (mode === 'throws')
            throw new Error('Graphics device reset during startup');
          return null;
        },
      );
    }, result);
    await page.goto('/');
    const watched = () =>
      page.evaluate(() => Reflect.get(window, 'viewportWatches'));
    await page.getByRole('button', { name: 'Start kicking' }).waitFor();
    expect(await watched()).toEqual([1]);
    await page.getByRole('button', { name: 'Start kicking' }).click();
    await page.getByRole('button', { name: 'From start', exact: true }).click();
    const heading =
      result === 'throws'
        ? 'The game has died'
        : 'This browser cannot draw the brawl';
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    await expect(page.locator('canvas')).toHaveCount(0);
    expect(await watched()).toEqual([1, 0]);
    if (result === 'refuses WebGL') return;
    await page.getByRole('button', { name: 'Dig it up' }).click();
    await startRun(page);
    await seekTick(page, 165, [[160, 'L']]);
    expect(await page.evaluate(() => window.__kiln?.log().inputs)).toEqual([
      [160, 'L'],
    ]);
    expect(await watched()).toEqual([1, 0, 1]);
    await expect(page.locator('.fury-canvas canvas')).toHaveCount(1);
  });
}

test('a hidden title waits to open WebGL and shares a stalled renderer with the selected Continue', async ({
  page,
  context,
}) => {
  const misses: string[] = [];
  page.on('pageerror', (error) => misses.push(error.message));
  await prepare(context, { save: { run: FIFTH_LEVEL, tutorialDone: true } });
  await page.addInitScript(() => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'hidden',
    });
    const canvas = HTMLCanvasElement.prototype;
    const original: typeof canvas.getContext = Reflect.get(
      canvas,
      'getContext',
    );
    const probes: string[] = [];
    Reflect.set(window, 'probes', probes);
    Reflect.set(
      canvas,
      'getContext',
      function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
        if (kind === 'webgl2') probes.push(kind);
        return Reflect.apply(original, this, [kind, ...rest]);
      },
    );
  });
  const requests: string[] = [];
  let release = () => {};
  const delayed = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/\/assets\/pixi-[\w-]+\.js(?:\?|$)/, async (route) => {
    requests.push(route.request().url());
    await delayed;
    await route.continue();
  });
  const probes = () => page.evaluate(() => Reflect.get(window, 'probes'));
  try {
    await page.goto('/');
    const keep = page.getByRole('button', { name: /Keep kicking.*level 5/ });
    await expect(keep).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(requests).toEqual([]);
    expect(await probes()).toEqual([]);
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        value: 'visible',
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect.poll(() => requests.length).toBe(1);
    await page.getByRole('button', { name: 'Controls' }).click();
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(keep).toBeVisible();
    const saved = await storedFury(page);
    await keep.click();
    await expect(page.getByRole('region', { name: 'Arena' })).toBeVisible();
    await page.keyboard.press('Enter');
    expect(await storedFury(page)).toBe(saved);
    expect(await probes()).toEqual([]);
  } finally {
    release();
  }
  await runPlaying(page);
  expect((await furyState(page)).stop).toBe(4);
  expect(requests).toHaveLength(1);
  expect(await probes()).toEqual(['webgl2', 'webgl2']);
  await expect(page.locator('.fury-canvas canvas')).toHaveCount(1);
  expect(misses).toEqual([]);
});
