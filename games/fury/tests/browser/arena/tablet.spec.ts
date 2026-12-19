import type { MemoryBudget } from '../../../../../packages/core/src/index';
import type { FuryArt } from '../../../src/view/art';
import { test } from '@playwright/test';
import { perfectBot, recordFury } from '../../support/fury-bot';
import { createFury } from '../../../src/sim/sim';
import {
  expect,
  furyState,
  prepare,
  runPlaying,
  seekTick,
  tapsIn,
  startRun,
} from '../fury-fixtures';

import { mediaRequests } from '../fury-probes';

test.use({
  viewport: { width: 1280, height: 800 },
  hasTouch: true,
  deviceScaleFactor: 2,
});

test('level 64 releases the Carnival cast before the two skies blend and finishes the fade offline', async ({
  page,
  context,
}) => {
  const seed = 11;
  const resume = { ...createFury({ seed }).checkpoint, stop: 62 };
  const run = recordFury(
    { seed, resume },
    perfectBot,
    (s) => s.phase === 'pick',
  );
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const scenery = () =>
    page.evaluate(() => {
      const art: FuryArt = Reflect.get(Object(window.__kiln), 'art');
      const env = Reflect.get(Object(window.__kiln?.run), 'd');
      const budget: MemoryBudget = Reflect.get(env, 'budget');
      return {
        sky: art.ready('/arcade/places/place-15.webp'),
        wheel: art.ready('/arcade/scenery/coffin-wheel.webp'),
        cast: art.ready('/arcade/cast/boardwalk.webp'),
        destination: art.ready('/arcade/places/place-16.webp'),
        imageBytes: budget.used('imageCopies'),
        gpuBytes: budget.used('gpu'),
        cap: budget.caps.gpu,
      };
    });
  await prepare(context, {
    save: { tutorialDone: true, runs: 3, run: resume },
    boot: { seed, hold: true },
  });
  await page.goto('/');
  await startRun(page, 'Keep kicking');
  await seekTick(page, run.end, tapsIn(run));
  expect(await scenery()).toMatchObject({
    sky: true,
    wheel: true,
    cast: true,
    destination: false,
  });
  await page.locator('button.fury-perk').first().click();
  await runPlaying(page);
  const files = mediaRequests(page);
  await context.setOffline(true);
  await seekTick(page, run.end + 110);
  const travel = await scenery();
  expect(travel).toMatchObject({
    sky: true,
    wheel: true,
    cast: true,
    destination: true,
  });
  await seekTick(page, run.end + 240);
  const fade = await scenery();
  expect(fade).toMatchObject({
    sky: true,
    wheel: true,
    cast: false,
    destination: true,
  });
  for (const memory of [travel, fade]) {
    expect(memory.cap).toBe(160 * 1024 * 1024);
    expect(memory.imageBytes).toBeLessThanOrEqual(32 * 1024 * 1024);
    expect(memory.gpuBytes).toBeLessThanOrEqual(memory.cap);
  }
  await seekTick(page, run.end + 360);
  expect((await furyState(page)).stop).toBe(63);
  expect(await scenery()).toMatchObject({
    sky: false,
    wheel: false,
    cast: false,
    destination: true,
  });
  expect([...files]).toEqual([]);
  expect(errors).toEqual([]);
});
