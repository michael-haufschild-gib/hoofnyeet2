import { expect, test } from '@playwright/test';
import {
  furyState,
  prepare,
  runPlaying,
  seekTick,
  startRun,
} from '../fury-fixtures';
import { applied } from '../fury-probes';

test('a held test run has no Debug mode and one repeated POWER key remains an ordinary single down', async ({
  page,
  context,
}) => {
  await prepare(context, {
    save: { tutorialDone: true },
    boot: { seed: 11, hold: true },
  });
  await page.goto('/');
  await startRun(page);
  await seekTick(page, 146);
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  const paused = page.getByRole('dialog', { name: 'Paused', exact: true });
  await expect(paused).toBeVisible();
  await expect(paused.getByRole('button', { name: /Debug mode/u })).toHaveCount(
    0,
  );
  await paused.getByRole('button', { name: 'Back to the violence' }).click();
  await runPlaying(page);
  await seekTick(page, 148);
  await page.keyboard.down('e');
  await page.keyboard.down('e');
  await page.keyboard.up('e');
  await seekTick(page, 152);
  expect(await applied(page)).toEqual(['cancel', 'P']);
  const state = await furyState(page);
  expect(state.meter.special ?? null).toBe(null);
  expect(state.footwork?.at(-1)?.key).toBe('P');
});
