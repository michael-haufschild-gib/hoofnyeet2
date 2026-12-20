import { expect, test } from '@playwright/test';
import { createFury } from '../../../src/sim/sim';
import { defaultFurySave } from '../../../src/save/save';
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
  await page.keyboard.down('e');
  await page.mouse.move(S.x + S.w / 4, S.y + S.h / 2);
  await page.mouse.down();
  await seekTick(page, 147);
  expect((await furyState(page)).meter.special).toMatchObject({
    id: 'copter',
    startTick: 147,
  });
  await page.mouse.up();
  await page.keyboard.up('e');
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
  await page.keyboard.press('Escape');
  const pause = page.getByRole('dialog', { name: 'Paused' });
  await expect(pause).toBeVisible();
  await expect(pause.getByRole('button', { name: 'Moves' })).toHaveCount(0);
  const controls = pause.getByRole('button', { name: 'Controls' });
  await controls.click();
  const guide = page.getByRole('dialog', { name: 'Controls' });
  await expect(guide.getByRole('listitem')).toHaveCount(3);
  await guide.getByRole('button', { name: 'Keyboard settings' }).click();
  const keys = page.getByRole('dialog', { name: 'Keyboard settings' });
  await expect(keys.getByRole('group', { name: 'POWER' })).toHaveCount(0);
  await keys.getByRole('button', { name: 'HOOF key A' }).click();
  await page.keyboard.press('e');
  await expect(keys).toContainText('E is reserved.');
  await page.keyboard.press('Escape');
  await expect(keys).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(keys).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(controls).toBeFocused();
  await pause.getByRole('button', { name: 'Back to the violence' }).click();
  await runPlaying(page);
  await seekTick(page, 151);
  expect(await applied(page)).toEqual(['cancel']);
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
