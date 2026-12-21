import { defaultFurySave } from '../../../src/save/save';
import { createFury } from '../../../src/sim/sim';
import { specialCharge } from '../../../src/sim/combat/charge';
import { expect, test } from '@playwright/test';
import {
  continueFifth,
  continueSaved,
  prepare,
  furyState,
  runPlaying,
  seekTick,
} from '../fury-fixtures';
import { applied, layoutOf, turnPhone } from '../fury-probes';

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

test('a death retry ignores keyboard and thumb presses through a phone turn and resumes the same count after pause', async ({
  page,
}) => {
  await continueFifth(page);
  await seekTick(page, 66);
  expect((await furyState(page)).phase).toBe('wave');
  await seekTick(page, 4500);
  const dead = await furyState(page);
  expect(dead.phase).toBe('dead');
  await page.getByRole('button', { name: /^Again/ }).tap();
  await runPlaying(page);
  await seekTick(page, 2);
  const retry = await furyState(page);
  const { tally } = dead.checkpoint;
  expect(tally.hits).toBe(6);
  expect(tally).not.toHaveProperty('carriedKicks');
  expect(retry.checkpoint).toEqual({
    ...dead.checkpoint,
    tally: { ...tally, forfeitedAt: 6 },
  });
  expect(retry.checkpoint.tally).not.toHaveProperty('carriedKicks');
  expect(retry.meter.rage).toBe(0);
  expect(specialCharge(retry)).toBe(0);
  expect(retry.goTick).toBe(426);
  await expect
    .poll(() => layoutOf(page))
    .toMatchObject({ width: 390, height: 844 });
  await page.keyboard.press('a');
  await page.touchscreen.tap(345, 478);
  await seekTick(page, 66);
  await page.touchscreen.tap(16, 747);
  await seekTick(page, 186);
  await turnPhone(page);
  await page.touchscreen.tap(80, 346);
  await page.touchscreen.tap(770, 346);
  await seekTick(page, 306);
  expect((await applied(page)).length).toBeGreaterThanOrEqual(5);
  await page.getByRole('button', { name: 'Pause', exact: true }).tap();
  const pause = page.getByRole('dialog', { name: 'Paused' });
  await expect(pause).toBeVisible();
  await expect(
    pause.getByRole('button', { name: 'Start this level over' }),
  ).toHaveCount(0);
  await pause.getByRole('button', { name: 'Back to the violence' }).tap();
  await runPlaying(page);
  expect((await furyState(page)).step).toBe(306);
  await seekTick(page, 307);
  await page.keyboard.press('Escape');
  await expect(pause).toBeVisible();
  await pause.locator('.fury-stop').tap();
  await page.keyboard.press('Escape');
  await runPlaying(page);
  expect(await furyState(page)).toMatchObject({ step: 307, goTick: 426 });
  await seekTick(page, 425);
  const waiting = await furyState(page);
  expect(waiting.phase).toBe('intro');
  expect(waiting.tally).toEqual(retry.tally);
  expect(waiting.meter).toEqual(retry.meter);
  expect(waiting.pony).toEqual(retry.pony);
  expect(waiting.enemies).toEqual([]);
  await page.keyboard.press('d');
  await seekTick(page, 426);
  const go = await furyState(page);
  expect(go.phase).toBe('wave');
  expect(go.pony.lastKick).toEqual(retry.pony.lastKick);
  await page.keyboard.press('d');
  await seekTick(page, 428);
  expect((await furyState(page)).pony.lastKick.side).toBe(1);
});

test('the retry report points to the same Fresh page by touch and keyboard before GO', async ({
  page,
  context,
}) => {
  const run = createFury({ seed: 11 }).checkpoint;
  run.stop = 40;
  run.tries = 1;
  run.tally.deaths = 1;
  run.tally.recent = ['LLRR.LL'];
  run.resting = [{ code: 'LLRR.RR', ticks: 1 }];
  await prepare(context, { boot: { hold: true } });
  await continueSaved(
    page,
    { ...defaultFurySave(), run, tutorialDone: true },
    24,
  );
  await seekTick(page, 1200, [
    [88, 'L'],
    [110, 'L'],
    [133, 'P'],
    [155, 'S'],
  ]);
  const report = page.getByRole('region', { name: 'Coroner’s report' });
  await expect(report).toContainText(
    'Thumbs on strike? Pause → Moves before GO. Fresh #03 adds 1.4s cover.',
  );
  await page.getByRole('button', { name: /^Again/ }).tap();
  await runPlaying(page);
  const pause = page.getByRole('dialog', { name: 'Paused' });
  const moves = pause.getByRole('button', { name: 'Moves', exact: true });
  const book = page.getByRole('dialog', { name: 'Moves' });
  for (const tick of [66, 306]) {
    await seekTick(page, tick);
    if (tick === 66) {
      await page.getByRole('button', { name: 'Pause', exact: true }).tap();
      await moves.tap();
    } else {
      await page.keyboard.press('Escape');
      await moves.press('Enter');
    }
    await expect(book.getByRole('heading', { level: 2 })).toContainText('03/6');
    await expect(book.locator('[data-cover="fresh"]')).toHaveText(
      'Fresh · +1.4s cover',
    );
    await book.getByRole('button', { name: 'Back', exact: true }).tap();
    await pause.getByRole('button', { name: 'Back to the violence' }).tap();
    await runPlaying(page);
    expect((await furyState(page)).step).toBe(tick);
  }
});

test('a level 34 death points both thumbs to a ready move while the two starters wait through the countdown', async ({
  page,
  context,
}) => {
  const run = createFury({ seed: 90317 }).checkpoint;
  run.stop = 33;
  run.resting = [
    { code: 'LLRR.LL', ticks: 520 },
    { code: 'LLRR.RR', ticks: 1240 },
  ];
  await prepare(context, { boot: { hold: true } });
  await continueSaved(
    page,
    { ...defaultFurySave(), run, tutorialDone: true },
    24,
  );
  await seekTick(page, 1200);
  const report = page.getByRole('region', { name: 'Coroner’s report' });
  await expect(report).toContainText('Pause → Moves shows who’s up.');
  await page.getByRole('button', { name: /^Again/ }).tap();
  await runPlaying(page);
  await seekTick(page, 306);
  await page.getByRole('button', { name: 'Pause', exact: true }).tap();
  const pause = page.getByRole('dialog', { name: 'Paused' });
  await expect(pause).toContainText(
    '#03 is ready. Rest counts down in battle.',
  );
  await pause.getByRole('button', { name: 'Moves', exact: true }).tap();
  const book = page.getByRole('dialog', { name: 'Moves' });
  await expect(book.getByRole('heading', { level: 2 })).toContainText('03/6');
  await expect(book.locator('[data-cover="ready"]')).toHaveText('Ready');
  await expect(book).toContainText('Reuse after 14s.');
  await book.getByRole('button', { name: 'All 6' }).tap();
  const rows = book.getByRole('list').getByRole('button');
  await expect(rows.nth(0)).toContainText('Rest 5s in battle');
  await expect(rows.nth(1)).toContainText('Rest 11s in battle');
  await expect(rows.nth(2)).toBeFocused();
  await expect(book.locator('[data-cover="fresh"]')).toHaveCount(0);
  await turnPhone(page);
  await rows.nth(1).tap();
  await expect(book.locator('[data-cover="rest"]')).toBeInViewport({
    ratio: 1,
  });
  await expect(book.locator('[data-cover="rest"]')).toHaveText(
    'Rest 11s in battle',
  );
  expect((await furyState(page)).step).toBe(306);
});
