import { test, type Page } from '@playwright/test';
import { mutatorDef } from '../../src/sim/gear/mutators';
import { createFury } from '../../src/sim/sim';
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
  await expect(page.getByRole('button', { name: /Madness/ })).toHaveCount(0);
  expect(await attempt(page)).toContain('paused');
  expect((await furyState(page)).step).toBe(4);
  await page.getByRole('button', { name: 'Back to the violence' }).click();
  await runPlaying(page);
  expect(await attempt(page)).toBe('stepped');
  expect(await page.evaluate(() => window.__kiln?.log().inputs)).toEqual([
    [5, 'R'],
  ]);
});

test('a paused level 25 lists its nine active rules through rotation and returns to the very same tick', async ({
  page,
  context,
}) => {
  const seed = 11;
  const run = { ...createFury({ seed }).checkpoint, stop: 24 };
  await page.setViewportSize({ width: 320, height: 568 });
  await prepare(context, {
    save: { tutorialDone: true, run },
    boot: { seed, hold: true },
  });
  await page.goto('/');
  await startRun(page, 'Keep kicking');
  await seekTick(page, 250);
  const before = await furyState(page);
  await page.getByRole('button', { name: 'Pause' }).click();
  const resume = page.getByRole('button', { name: 'Back to the violence' });
  await expect(resume).toBeFocused();
  const list = page.getByRole('button', { name: 'Madness ×9' });
  await expect(list).toBeInViewport({ ratio: 1 });
  await list.press('Enter');
  const guide = page.getByRole('dialog', { name: 'Madness' });
  await expect(guide).toContainText('Level 25 • Brenda’s Brood');
  await expect(guide.getByRole('heading', { level: 3 })).toHaveText(
    before.muts.map((id) => mutatorDef(id).name),
  );
  const giants = guide.getByRole('listitem').filter({ hasText: 'BIG BOYS' });
  await expect(giants).toContainText('One extra hit. PERFECT skips it.');
  const back = guide.getByRole('button', { name: 'Back', exact: true });
  await expect(guide.getByRole('listitem').last()).toBeInViewport({ ratio: 1 });
  await expect(back).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(guide.getByRole('listitem').last()).toBeInViewport({ ratio: 1 });
  await expect(back).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await expect(list).toBeFocused();
  await list.click();
  await back.click();
  await expect(guide).toHaveCount(0);
  await resume.click();
  await runPlaying(page);
  expect((await furyState(page)).step).toBe(250);
  await seekTick(page, 252);
  expect(await page.evaluate(() => window.__kiln?.log().inputs)).toEqual([]);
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
