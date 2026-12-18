import { test, type Page } from '@playwright/test';
import {
  callFury,
  expect,
  furyState,
  prepare,
  runPlaying,
  seekTick,
  startRun,
} from './fury-fixtures';

/** Bound the number of state reads so an inert frame cannot spin the page forever. */
async function attempt(page: Page) {
  return page.evaluate(async () => {
    const handle = window.__kiln;
    const seek: unknown = handle && Reflect.get(handle, 'seekTick');
    if (!handle || typeof seek !== 'function')
      throw new Error('missing seekTick');
    const ui = handle.run.ui;
    const get = ui.get.bind(ui);
    let reads = 0;
    Reflect.set(ui, 'get', () => {
      if (++reads > 12) throw new Error('unbounded seek');
      return get();
    });
    try {
      const tick = Number(Reflect.get(Object(handle.state()), 'step'));
      await Reflect.apply(seek, handle, [tick + 2, [[tick + 1, 'R']]]);
      return 'stepped';
    } catch (error) {
      return String(error);
    } finally {
      Reflect.set(ui, 'get', get);
    }
  });
}

test('a seek during pause rejects before the next tap and resumes on its exact tick', async ({
  page,
  context,
}) => {
  await prepare(context, { boot: { seed: 11, hold: true } });
  await page.goto('/');
  await startRun(page);
  await seekTick(page, 4);
  await page.getByRole('button', { name: 'Pause' }).click();
  expect(await attempt(page)).toContain('paused');
  expect((await furyState(page)).step).toBe(4);
  await page.getByRole('button', { name: 'Back to the violence' }).click();
  await runPlaying(page);
  expect(await attempt(page)).toBe('stepped');
  expect(await page.evaluate(() => window.__kiln?.log().inputs)).toEqual([
    [5, 'R'],
  ]);
});

test('a seek after release rejects before injecting taps into the running game', async ({
  page,
  context,
}) => {
  await prepare(context, { boot: { seed: 11, hold: true } });
  await page.goto('/');
  await startRun(page);
  await callFury(page, 'release');
  expect(await attempt(page)).toContain('held run');
  expect(await page.evaluate(() => window.__kiln?.log().inputs)).toEqual([]);
});
