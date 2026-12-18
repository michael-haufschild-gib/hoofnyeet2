import { expect, test } from '@playwright/test';
import { prepare, seekTick, startRun } from './fury-fixtures';
import { applied, layoutOf } from './fury-probes';

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

test('either thumb hits the full width special and the lane taps still kick after a turn', async ({
  context,
  page,
  browserName,
}) => {
  await prepare(context, {
    save: { tutorialDone: true },
    boot: { hold: true, seed: 11 },
  });
  await page.goto('/');
  await startRun(page);
  await seekTick(page, 2);
  await page.touchscreen.tap(16, 747);
  await page.touchscreen.tap(378, 820);
  await page.touchscreen.tap(45, 478);
  await page.touchscreen.tap(345, 478);
  if (browserName === 'chromium') {
    const cdp = await context.newCDPSession(page);
    const left = { x: 80, y: 652, id: 1 };
    const right = { x: 310, y: 652, id: 2 };
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [left],
    });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [left, right],
    });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await cdp.detach();
  } else {
    await page.touchscreen.tap(80, 652);
    await page.touchscreen.tap(310, 652);
  }
  await seekTick(page, 4);
  expect(await applied(page)).toEqual(['S', 'S', 'L', 'R', 'L', 'R']);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect
    .poll(() => layoutOf(page))
    .toMatchObject({ width: 844, height: 390 });
  await seekTick(page, 6);
  await page.touchscreen.tap(422, 346);
  await page.touchscreen.tap(770, 346);
  await page.touchscreen.tap(80, 346);
  await seekTick(page, 8);
  expect((await applied(page)).slice(6)).toEqual(['S', 'R', 'L']);
});
