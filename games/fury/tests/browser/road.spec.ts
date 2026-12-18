import { test } from '@playwright/test';
import { createFury } from '../../src/sim/sim';
import {
  callFury,
  expect,
  furyState,
  prepare,
  seekTick,
  startRun,
} from './fury-fixtures';

test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const TROPHY = '/arcade/gear/sneeze.webp';
const PELICAN = '/arcade/menagerie.webp';

test('a missing trophy, banner pilot and physics module leave the current fight playable without page errors', async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  const missing = new Set<string>();
  page.on('pageerror', (e) => errors.push(e.message));
  const run = { ...createFury({ seed: 11 }).checkpoint, stop: 3 };
  await prepare(context, {
    save: { tutorialDone: true, runs: 3, run },
    boot: { seed: 11, hold: true },
  });
  await page.route(
    (url) =>
      [PELICAN, TROPHY].includes(url.pathname) ||
      url.pathname.endsWith('.wasm'),
    (route) => {
      const path = new URL(route.request().url()).pathname;
      missing.add(path.endsWith('.wasm') ? 'physics' : path);
      return route.fulfill({ status: 404 });
    },
  );
  await page.goto('/');
  await startRun(page, 'Keep kicking');
  await callFury(page, 'assetsIdle');
  await seekTick(page, 300);
  expect((await furyState(page)).phase).toBe('wave');
  expect([...missing].sort()).toEqual([TROPHY, PELICAN, 'physics']);
  expect(errors).toEqual([]);
});
