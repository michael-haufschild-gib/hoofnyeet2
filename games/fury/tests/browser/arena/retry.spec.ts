import { specialCharge } from '../../../src/sim/combat/charge';
import { expect, test } from '@playwright/test';
import {
  continueFifth,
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
