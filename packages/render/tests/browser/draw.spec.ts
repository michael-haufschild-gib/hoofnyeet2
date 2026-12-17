import { expect, test } from '@playwright/test';
import { fixture, pageErrors } from './page.ts';

/** Opens the render/draw fixture and a host on it. */
async function openDraw(page: Parameters<typeof fixture>[0]): Promise<void> {
  await page.goto('/tooling/e2e/harness.html?fixture=render%2Fdraw');
  await expect(page.locator('html')).toHaveAttribute('data-harness', 'ready');
  expect(await fixture(page, 'open')).toEqual({ version: 2 });
}

test('passes written on the shader kit compile and link in GLSL ES 3.00: full tints, cheap tints at half, off leaves white, and all three draw the same after a lost context', async ({
  page,
}) => {
  const errors = pageErrors(page);
  await openDraw(page);
  const report = await fixture(page, 'passes');
  expect(report).toEqual({
    live: ['tint-full:full', 'tint-cheap:cheap', 'tint-off:off'],
    before: [
      [1, 0, 0, 1],
      [0.5, 0, 0, 1],
      [1, 1, 1, 1],
    ],
    after: [
      [1, 0, 0, 1],
      [0.5, 0, 0, 1],
      [1, 1, 1, 1],
    ],
  });
  expect(errors).toEqual([]);
});

test('a label font installs from a loaded catalog face once a frame has passed, and a label set in it draws', async ({
  page,
}) => {
  const errors = pageErrors(page);
  await openDraw(page);
  const report = await fixture(page, 'labels');
  expect(report).toMatchObject({ live: ['page/game:font:kiln-label'] });
  expect(Reflect.get(Object(report), 'lit')).toBeGreaterThan(200);
  expect(Reflect.get(Object(report), 'width')).toBeGreaterThan(40);
  expect(errors).toEqual([]);
});

test('a particle field draws into a ParticleContainer and draws nothing once its particles outlived their life', async ({
  page,
}) => {
  const errors = pageErrors(page);
  await openDraw(page);
  const report = await fixture(page, 'particles');
  expect(report).toMatchObject({ count: 0, after: 0 });
  expect(Reflect.get(Object(report), 'lit')).toBeGreaterThan(64);
  expect(errors).toEqual([]);
});
