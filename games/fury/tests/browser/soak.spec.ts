import { test, type Page } from '@playwright/test';
import {
  callFury,
  expect,
  furyState,
  picturesLoaded,
  prepare,
  runPlaying,
  seekTick,
  startRun,
  watch,
} from './fury-fixtures';

/**
 * Pixi's collector (GCSystem: 60 s idle, checked every 30 s on the host's
 * frame time) frees the GPU copy of every picture a run has not drawn for
 * a minute; a later level must upload them again. Pixi before 8.19 turned
 * a collected picture freed later into a call on a dead renderer
 * (pixijs/pixijs#12038). The page clock jumps the minute, so the soak takes
 * seconds, and the run plays on through the jump as through any hitch.
 */

/** Milliseconds the page clock jumps: past gcMaxUnusedTime and two GC checks. */
const IDLE_MS = 61_000;

/** A player past the tutorial, so Start kicking goes straight to a run. */
const RETURNING = { tutorialDone: true, runs: 3 };

/**
 * Watches every picture the run on screen has loaded; resolves how to read
 * how many of them Pixi has unloaded since.
 */
async function watchCollector(page: Page) {
  await page.evaluate(() => {
    const art: unknown = Reflect.get(Object(window.__kiln), 'art');
    const loaded: unknown = Reflect.get(Object(art), 'loaded');
    if (!(loaded instanceof Map))
      throw new Error('FuryArt no longer keeps its pictures in loaded');
    const collected = new Set<unknown>();
    Reflect.set(window, '__collected', collected);
    for (const [path, texture] of loaded) {
      const source: unknown = Reflect.get(Object(texture), 'source');
      const once: unknown = Reflect.get(Object(source), 'once');
      if (typeof once !== 'function') throw new Error(`${path} has no source`);
      Reflect.apply(once, source, ['unload', () => collected.add(path)]);
    }
  });
  return () =>
    page.evaluate((): unknown =>
      Reflect.get(Object(Reflect.get(window, '__collected')), 'size'),
    );
}

test('a run whose idle pictures Pixi collected after a minute on the page clock plays on, dies, goes again and draws the next level with no page or console errors', async ({
  page,
  context,
  baseURL,
}) => {
  await page.clock.install();
  const trouble = watch(page, new URL(baseURL ?? '').origin);
  await prepare(context, { save: RETURNING, boot: { hold: true } });
  await page.goto('/');
  await picturesLoaded(page);
  await startRun(page);
  await seekTick(page, 2);
  const collected = await watchCollector(page);
  await callFury(page, 'release');
  await page.clock.fastForward(IDLE_MS);
  await expect.poll(collected).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.__kiln?.run.status.get().kind)).toBe(
    'running',
  );

  const results = page.getByRole('region', { name: 'Results' });
  await expect(results).toBeVisible({ timeout: 45_000 });
  expect((await furyState(page)).phase).toBe('dead');
  await results.getByRole('button', { name: /^Again/ }).click();
  await expect(results).toBeHidden();
  await runPlaying(page);
  await expect
    .poll(async () => (await furyState(page)).step)
    .toBeGreaterThan(4);
  await expect(page.locator('.fury-canvas canvas')).toHaveCount(1);

  expect(trouble.errors).toEqual([]);
  expect(trouble.console).toEqual([]);
  expect(trouble.failed).toEqual([]);
});
