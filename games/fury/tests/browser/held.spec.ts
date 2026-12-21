import { readFileSync } from 'node:fs';
import { test, type Page } from '@playwright/test';
import { mutatorDef } from '../../src/sim/gear/mutators';
import { createFury } from '../../src/sim/sim';
import { GADGET_LEVELS, PERK_IDS } from '../../src/sim/types/perk-ids';
import type { Checkpoint } from '../../src/sim/types/types';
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
    [5, 'cancel'],
    [5, 'R'],
  ]);
});

async function keepKicking(page: Page, run: Checkpoint) {
  await page.setViewportSize({ width: 320, height: 568 });
  await prepare(page.context(), {
    save: { tutorialDone: true, run },
    boot: { seed: run.seed, hold: true },
  });
  await page.goto('/');
  await startRun(page, 'Keep kicking');
}

test('a paused level 25 lists its nine active rules through rotation and returns to the very same tick', async ({
  page,
}) => {
  const run = { ...createFury({ seed: 11 }).checkpoint, stop: 24 };
  await keepKicking(page, run);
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
  expect(await page.evaluate(() => window.__kiln?.log().inputs)).toEqual([
    [251, 'cancel'],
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

test('a fully equipped pony can read each perk and its machine rank while the level stays frozen', async ({
  page,
}) => {
  const seed = 11;
  const run = createFury({
    seed,
    perks: [...PERK_IDS, 'fridge', 'fridge'],
  }).checkpoint;
  run.stop = 24;
  await keepKicking(page, run);
  await seekTick(page, 205);
  await page.getByRole('button', { name: 'Pause' }).click();
  const inspect = page.getByRole('button', {
    name: 'Gear ×' + PERK_IDS.length,
  });
  const guide = page.getByRole('dialog', { name: 'Gear' });
  const back = guide.getByRole('button', { name: 'Back', exact: true });
  await expect(inspect).toBeInViewport({ ratio: 1 });
  await inspect.press('Enter');
  await expect(back).toBeFocused();
  const items = guide.getByRole('listitem');
  await expect(items).toHaveCount(PERK_IDS.length);
  const fridge = items.filter({ hasText: 'Falling Fridge' });
  await expect(fridge).toHaveCount(1);
  await expect(fridge).toContainText('Falling Fridge MK3');
  await expect(fridge).toContainText('Maxed • Level 3 of ' + GADGET_LEVELS);
  await expect(guide).toContainText('At least 8s between attacks');
  await expect(fridge).toContainText('36 beats to recharge');
  await expect(fridge).toContainText(
    'Crushes the queue. Spits frozen fish at survivors.',
  );
  await expect(items.filter({ hasText: 'Long Legs' })).toContainText(
    'Kick from a quarter further away.',
  );
  for (const size of [
    { width: 320, height: 568 },
    { width: 568, height: 320 },
    { width: 1280, height: 720 },
  ]) {
    await page.setViewportSize(size);
    await back.press('End');
    await expect(items.last()).toBeInViewport({ ratio: 1 });
    // End can still be moving when the last line clears the padding.
    // Measure ArrowUp from rest so neither key can mask the other.
    let bottom = 0;
    await expect
      .poll(async () => {
        const previous = bottom;
        bottom = await guide.evaluate((el) => el.scrollTop);
        return bottom - previous;
      })
      .toBe(0);
    await expect(back).toBeFocused();
    expect(bottom).toBeGreaterThan(0);
    // WebKit scrolls on a held arrow, starting on the next frame.
    await page.keyboard.down('ArrowUp');
    await expect
      .poll(() => guide.evaluate((el) => el.scrollTop))
      .toBeLessThan(bottom);
    await page.keyboard.up('ArrowUp');
    await expect(back).toBeInViewport({ ratio: 1 });
    await expect
      .poll(() => guide.evaluate((el) => el.scrollWidth - el.clientWidth))
      .toBe(0);
  }
  await page.keyboard.press('Escape');
  await expect(inspect).toBeFocused();
  await page.getByRole('button', { name: 'Back to the violence' }).click();
  await runPlaying(page);
  const current = await furyState(page);
  expect(current.step).toBe(205);
  expect(current.perks).toEqual(run.perks);
  expect(await page.evaluate(() => window.__kiln?.log().inputs)).toEqual([]);
});

test('a delayed honey jar holds Continue at the loader and the first pause shows both gear illustrations', async ({
  page,
  context,
}) => {
  const run = createFury({
    seed: 11,
    perks: ['piano', 'coil', 'honey', 'feather'],
  }).checkpoint;
  run.stop = 4;
  await page.setViewportSize({ width: 320, height: 568 });
  await prepare(context, {
    save: { tutorialDone: true, run },
    boot: { seed: 11, hold: true },
  });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  let deliver: () => void = () => {
    throw new Error('No pending icon');
  };
  const wait = new Promise<void>((resolve) => {
    deliver = resolve;
  });
  const blocked = (url: URL) => url.pathname === '/arcade/gear/honey.webp';
  let requested = false;
  await page.route(blocked, async (route) => {
    requested = true;
    await wait;
    await route.continue();
  });
  try {
    await page.goto('/');
    await page.getByRole('button', { name: /Keep kicking/ }).click();
    await expect.poll(() => requested).toBe(true);
    await expect(page.getByText('Sharpening hooves…')).toBeVisible();
    const loading = page.getByRole('progressbar', {
      name: 'Level 5 · Cheese Moon',
    });
    await expect(loading).toHaveAttribute('max', '5');
    await expect(loading).toHaveAttribute('value', '4');
    await expect(page.getByText('Cheese Moon', { exact: true })).toBeVisible();
    await expect(page.locator('.fury-forge .fury-rivet')).toHaveCount(4);
    await expect(page.getByRole('button', { name: 'Pause' })).toHaveCount(0);
  } finally {
    deliver();
  }
  await runPlaying(page);
  expect((await furyState(page)).step).toBe(0);
  await page.locator('.fury-pause').click();
  const preview = page.locator('.fury-pockets');
  await expect(preview.locator('[data-page="bridle"]')).toBeVisible();
  await preview.click();
  const gear = page.locator('.fury-inventory');
  const feather = gear.locator('[data-page="bridle"]');
  const honey = gear.locator('[data-page="saddlebag"][data-column="2"]');
  for (const [icon, name] of [
    [feather, 'bridle'],
    [honey, 'saddlebag'],
  ] as const) {
    await expect(icon).toBeVisible();
    await expect(icon.locator('img')).toBeVisible();
    await expect(icon.locator('img')).toHaveJSProperty('naturalWidth', 160);
    const plate = await icon.evaluate(
      (node) => getComputedStyle(node, '::before').backgroundImage,
    );
    expect(plate).toContain(
      readFileSync('public/arcade/cast/' + name + '.webp', 'base64'),
    );
  }
  await page.keyboard.press('Escape');
  await page.locator('.fury-paused .fury-play').click();
  await runPlaying(page);
  await seekTick(page, 200);
  expect((await furyState(page)).phase).toBe('wave');
  expect(errors).toEqual([]);
});
