import { test } from '@playwright/test';
import { createFury } from '../../src/sim/sim';
import {
  expect,
  furyState,
  prepare,
  runPlaying,
  seekTick,
} from './fury-fixtures';
import { applied } from './fury-probes';

test('a fresh desktop game teaches every move before play and consumes no presses from the controls dialog', async ({
  page,
  context,
}) => {
  await prepare(context, { boot: { hold: true } });
  await page.goto('/');
  const start = page.getByRole('button', { name: 'Start kicking' });
  await start.press('Enter');
  const guide = page.getByRole('dialog', { name: 'Controls' });
  const play = guide.getByRole('button', { name: 'Play', exact: true });
  await expect(play).toBeFocused();
  await expect(guide.getByRole('heading', { level: 3 })).toHaveText([
    'HOOF',
    'SPECIAL',
    'YEET',
  ]);
  await expect(guide.locator('kbd')).toHaveText([
    '←',
    'A',
    '↑',
    'W',
    '→',
    'S',
    'D',
  ]);
  await expect(guide.getByRole('listitem')).toHaveText([
    /Left click/,
    /Wheel click/,
    /Right click/,
  ]);
  await expect(guide).toContainText('Land 5 kicks');
  for (const key of ['ArrowUp', 'a', 'w', 's']) await page.keyboard.press(key);
  await expect(guide).toBeVisible();
  await expect(page.getByRole('region', { name: 'Arena' })).toHaveCount(0);
  expect(
    await page.evaluate(() => window.__kiln?.run.status.get().kind ?? 'idle'),
  ).toBe('idle');
  await page.keyboard.press('Escape');
  await expect(start).toBeFocused();
  await start.click();
  await expect(play).toBeFocused();
  await page.keyboard.press('Space');
  await runPlaying(page);
  expect((await furyState(page)).step).toBe(0);
  await seekTick(page, 4);
  expect(await applied(page)).toEqual([]);
  await expect(
    page.getByRole('region', { name: 'Arena' }),
  ).toHaveAccessibleDescription(/Special.*W.*wheel/i);
});

test('desktop help opens without navigating or starting a run and pause help leaves the fight stopped', async ({
  page,
  context,
}) => {
  await prepare(context, {
    save: { tutorialDone: true },
    boot: { hold: true },
  });
  await page.goto('/');
  const help = page.getByRole('button', { name: 'Controls' });
  const guide = page.getByRole('dialog', { name: 'Controls' });
  await help.press('Space');
  await expect(guide).toBeVisible();
  await expect(guide.getByRole('button', { name: 'Play' })).toHaveCount(0);
  await guide.getByRole('button', { name: 'Back' }).click();
  await expect(help).toBeFocused();
  await page.getByRole('button', { name: 'Start kicking' }).click();
  await guide.getByRole('button', { name: 'Play', exact: true }).click();
  await runPlaying(page);
  await page.getByRole('button', { name: 'Pause' }).click();
  await help.press('Enter');
  await expect(guide).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
  expect(await page.evaluate(() => window.__kiln?.run.status.get().kind)).toBe(
    'paused',
  );
  await page.getByRole('button', { name: 'Back to the violence' }).click();
  await runPlaying(page);
  await seekTick(page, 8);
  expect((await furyState(page)).step).toBe(8);
  expect(await applied(page)).toEqual([]);
});

test('the desktop guide keeps all three controls and Play reachable in short and narrow windows', async ({
  page,
  context,
}) => {
  await prepare(context, {});
  await page.goto('/');
  await page.getByRole('button', { name: 'Start kicking' }).click();
  const guide = page.getByRole('dialog', { name: 'Controls' });
  const play = guide.getByRole('button', { name: 'Play', exact: true });
  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 800, height: 450 },
    { width: 568, height: 320 },
    { width: 320, height: 568 },
  ]) {
    await page.setViewportSize(viewport);
    await expect(play).toBeInViewport({ ratio: 1 });
    await expect(guide.getByText('Wheel click')).toBeInViewport({ ratio: 1 });
    await expect
      .poll(() => guide.evaluate((el) => el.scrollWidth - el.clientWidth))
      .toBe(0);
  }
});

test('the daily score changes at UTC midnight even while the player stays on the title', async ({
  page,
  context,
}) => {
  await page.clock.install({ time: new Date('2040-06-10T23:59:00Z') });
  await prepare(context, {
    save: { daily: { day: '2040-06-10', score: 7935 } },
  });
  await page.goto('/');
  const daily = page.getByRole('button', { name: /Daily massacre/ });
  await expect(daily).toContainText("today's best 7,935");
  await page.clock.fastForward(61_000);
  await expect(daily).toHaveAccessibleName('Daily massacre');
});

test('a death before level two still offers the original seed and accumulated pity from the title', async ({
  page,
  context,
}) => {
  const first = createFury({ seed: 57 });
  const run = first.checkpoint;
  run.tries = 2;
  await prepare(context, {
    save: { tutorialDone: true, run },
    boot: { hold: true },
  });
  await page.goto('/');
  const keep = page.getByRole('button', { name: /Keep kicking.*level 1/ });
  await expect(keep).toBeVisible();
  await keep.click();
  await runPlaying(page);
  const resumed = await furyState(page);
  expect(resumed.pony.hearts).toBe(first.pony.hearts + 1);
  expect(resumed.checkpoint).toMatchObject({
    seed: 57,
    stop: 0,
    tries: 2,
  });
});
