import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { decodeSave } from '../../../../../packages/core/src/index';
import { createFury } from '../../../src/sim/sim';
import { defaultFurySave, FURY_SAVE } from '../../../src/save/save';
import { FOOTWORK_BILL } from '../../../src/content/footwork';
import {
  continueSaved,
  furyState,
  prepare,
  runPlaying,
  seekTick,
  storedFury,
} from '../fury-fixtures';
import { applied, layoutOf, turnPhone } from '../fury-probes';

test('level nineteen keeps SPECIAL on both halves of the lower row and spends it on the first down even with E held', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prepare(context, { boot: { seed: 11, hold: true } });
  const run = { ...createFury({ seed: 11 }).checkpoint, stop: 18, tries: 1 };
  run.tally.hits = 20;
  run.tally.drawnSpecial = 'copter';
  await continueSaved(
    page,
    { ...defaultFurySave(), tutorialDone: true, run },
    146,
  );
  await expect(page.locator('#fury-pads')).not.toContainText('Power');
  const layout = await layoutOf(page);
  if (!layout) throw new Error('Missing portrait layout');
  const { P, S, L, R } = layout.pads;
  expect(P.w).toBe(0);
  expect(S.w).toBeGreaterThan(L.w * 1.9);
  expect(S.x).toBeLessThanOrEqual(L.x + L.w / 2);
  expect(S.x + S.w).toBeGreaterThanOrEqual(R.x + R.w / 2);
  await page.keyboard.down('s');
  await page.mouse.move(S.x + S.w / 4, S.y + S.h / 2);
  await page.mouse.down();
  await seekTick(page, 147);
  expect((await furyState(page)).meter.special).toMatchObject({
    id: 'copter',
    startTick: 147,
  });
  await page.mouse.up();
  await page.keyboard.up('s');
  await seekTick(page, 149);
  expect(await applied(page)).toEqual(['sDown', 'sUp']);
  await turnPhone(page);
  const wide = await layoutOf(page);
  if (!wide) throw new Error('Missing landscape layout');
  expect(wide.pads.P.w).toBe(0);
  expect(wide.pads.S.x + wide.pads.S.w / 2).toBeCloseTo(422, 0);
});

test('Escape opens Pause while closing Controls there restores its button and never leaks a POWER press', async ({
  page,
  context,
}) => {
  await prepare(context, { boot: { seed: 11, hold: true } });
  const run = { ...createFury({ seed: 11 }).checkpoint, stop: 18 };
  await continueSaved(
    page,
    { ...defaultFurySave(), tutorialDone: true, run },
    146,
  );
  await page.keyboard.down('Escape');
  const pause = page.getByRole('dialog', { name: 'Paused' });
  const resume = pause.getByRole('button', { name: 'Back to the violence' });
  await expect(resume).toBeFocused();
  await page.keyboard.down('Escape');
  await page.keyboard.up('Escape');
  await expect(pause).toBeVisible();
  expect((await furyState(page)).step).toBe(146);
  await expect(pause.getByRole('button', { name: 'Moves' })).toHaveCount(0);
  const controls = pause.getByRole('button', { name: 'Controls' });
  await controls.click();
  const guide = page.getByRole('dialog', { name: 'Controls' });
  await expect(guide.getByRole('listitem')).toHaveCount(3);
  await guide.getByRole('button', { name: 'Keyboard & mouse' }).click();
  const keys = page.getByRole('dialog', { name: 'Keyboard & mouse' });
  await expect(keys.getByRole('group', { name: 'POWER' })).toHaveCount(0);
  await keys.getByRole('button', { name: 'HOOF key A' }).click();
  await page.keyboard.press('s');
  await expect(keys).toContainText('S is reserved.');
  await page.keyboard.down('Escape');
  await expect(keys).toContainText('Pick a key or mouse control.');
  await page.keyboard.down('Escape');
  await page.keyboard.up('Escape');
  await expect(keys).toBeVisible();
  await page.keyboard.down('Escape');
  await expect(keys).toHaveCount(0);
  await page.keyboard.down('Escape');
  await page.keyboard.up('Escape');
  await expect(guide).toBeVisible();
  await page.keyboard.down('Escape');
  await expect(controls).toBeFocused();
  await page.keyboard.down('Escape');
  await page.keyboard.up('Escape');
  await expect(controls).toBeFocused();
  await resume.click();
  await runPlaying(page);
  await seekTick(page, 151);
  expect(await applied(page)).toEqual(['cancel']);
});

test('Continue recovers focus after a hidden pause and waits for a fresh Escape before moving', async ({
  page,
  context,
}) => {
  const text = readFileSync(
    'games/fury/tests/fixtures/fury-save-v19.json',
    'utf8',
  );
  const save = decodeSave(FURY_SAVE, () => text).value;
  await prepare(context, { boot: { seed: 11, hold: true } });
  await continueSaved(page, save, 23);
  const before = await furyState(page);
  expect(before.checkpoint.rampage?.ticks).toBe(449);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'hidden',
    });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const resume = page.getByRole('button', { name: 'Back to the violence' });
  await expect(resume).toBeVisible();
  await resume.blur();
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'visibilityState');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(resume).toBeFocused();
  expect(await furyState(page)).toEqual(before);
  await page.keyboard.press('Escape');
  await runPlaying(page);
  await seekTick(page, 24);
  expect(await applied(page)).toEqual(['cancel']);
  expect((await furyState(page)).checkpoint).toEqual(before.checkpoint);
});

test('Free Play resumes once after a click on the split and leaves Escape available to the page', async ({
  page,
  context,
}) => {
  const run = { ...createFury({ seed: 11 }).checkpoint, stop: 4 };
  await prepare(context, { save: { run }, boot: { seed: 11, hold: true } });
  await page.goto('/');
  const free = page.getByRole('button', { name: 'Free Play', exact: true });
  await expect(free).toBeVisible();
  const held = await storedFury(page);
  await free.click();
  await page.getByRole('button', { name: 'Play level 1', exact: true }).click();
  const guide = page.getByRole('dialog', { name: 'Controls' });
  await guide.getByRole('button', { name: 'Play', exact: true }).click();
  await runPlaying(page);
  await seekTick(page, 120);
  await page.keyboard.press('Escape');
  const pause = page.getByRole('dialog', { name: 'Paused' });
  const splits = pause.locator('.fury-splits dd');
  await expect(splits).toHaveText(['0:01.000', '0:01.000']);
  await page.keyboard.press('Control+Escape');
  await expect(pause).toBeVisible();
  const box = await splits.first().boundingBox();
  if (!box) throw new Error('Missing pause clock');
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.evaluate(() => {
    window.addEventListener(
      'keydown',
      (event) => {
        document.body.dataset.resume = String(event.defaultPrevented);
      },
      { once: true },
    );
  });
  await page.keyboard.down('Escape');
  await runPlaying(page);
  await expect(page.locator('body')).toHaveAttribute('data-resume', 'false');
  await page.keyboard.down('Escape');
  await page.keyboard.up('Escape');
  await expect(pause).toHaveCount(0);
  await seekTick(page, 180);
  expect(await applied(page)).toEqual(['cancel']);
  await page.keyboard.press('Escape');
  await expect(splits).toHaveText(['0:01.500', '0:01.500']);
  expect(await storedFury(page)).toBe(held);
});

for (const [level, total] of [
  [20, 1],
  [23, 1],
  [24, 2],
  [26, 3],
] as const) {
  test(`the saved title at level ${level} teaches only ${total} earned moves and wraps without showing the next reward`, async ({
    page,
    context,
  }) => {
    const run = { ...createFury({ seed: 11 }).checkpoint, stop: level - 1 };
    await prepare(context, {
      save: { tutorialDone: true, run },
      boot: { seed: 11, hold: true },
    });
    await page.goto('/');
    const open = page.getByRole('button', { name: 'Moves', exact: true });
    await expect(open).toBeVisible();
    const save = await storedFury(page);
    await open.click();
    const book = page.getByRole('dialog', { name: 'Moves' });
    await expect(book).toContainText(FOOTWORK_BILL['LLRR.LL'].name);
    await expect(book.getByRole('heading', { level: 2 })).toContainText(
      '01/' + total,
    );
    const prev = book.getByRole('button', { name: 'Previous move' });
    if (total === 1) {
      await expect(prev).toHaveCount(0);
      await expect(book.getByRole('button', { name: 'Next move' })).toHaveCount(
        0,
      );
      await expect(book).toContainText('HOOF twice. POWER, then SPECIAL.');
    } else {
      await prev.click();
      await expect(book.getByRole('heading', { level: 2 })).toContainText(
        '0' + total + '/' + total,
      );
      await book.getByRole('button', { name: 'All ' + total }).click();
      const list = book.getByRole('list', { name: 'All moves' });
      await expect(list.getByRole('button')).toHaveCount(total);
      await expect(list).not.toContainText(FOOTWORK_BILL['LLRR.LRL'].name);
      await expect(list.getByRole('heading').first()).toContainText(
        '01–0' + total,
      );
      await list.getByRole('button').first().click();
    }
    await page.keyboard.press('Escape');
    await expect(open).toBeFocused();
    expect(await storedFury(page)).toEqual(save);
  });
}
