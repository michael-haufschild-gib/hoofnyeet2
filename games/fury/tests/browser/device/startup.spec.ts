import { test } from '@playwright/test';
import { expect, prepare, seekTick, startRun } from '../fury-fixtures';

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
