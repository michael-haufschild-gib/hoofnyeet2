import { test } from '@playwright/test';
import { createFury } from '../../src/sim/sim';
import { expect, furyState, prepare, runPlaying } from './fury-fixtures';

test.use({ hasTouch: true });
for (const viewport of [
  { width: 390, height: 844 },
  { width: 844, height: 390 },
]) {
  test(`at ${viewport.width}px a touch player can read the pad instructions and start immediately`, async ({
    page,
    context,
  }) => {
    await page.setViewportSize(viewport);
    await prepare(context, { boot: { hold: true } });
    await page.goto('/');
    await page.getByRole('button', { name: 'Controls' }).tap();
    const guide = page.getByRole('dialog', { name: 'Controls' });
    await expect(guide).toContainText('Tap either side');
    const tip = guide.locator('.fury-charge-tip');
    await expect(tip).toContainText('Land 5 kicks. Press SPECIAL when gold.');
    await expect(tip).toContainText(
      'Full AUTO fires on your next kick in a fight.',
    );
    await expect(tip).toBeInViewport({ ratio: 1 });
    await expect(guide.locator('kbd')).toHaveCount(0);
    await guide.getByRole('button', { name: 'Back' }).tap();
    await page.getByRole('button', { name: 'Start kicking' }).tap();
    await expect(page.getByRole('region', { name: 'Arena' })).toBeVisible();
    await expect(guide).toHaveCount(0);
    await runPlaying(page);
    expect((await furyState(page)).step).toBe(0);
  });
}

test('touch New run warns about the level 5 save before Play and leaves it intact on Back', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const run = { ...createFury({ seed: 48 }).checkpoint, stop: 4 };
  await prepare(context, { save: { run }, boot: { hold: true } });
  await page.goto('/');
  const fresh = page.getByRole('button', { name: 'New run' });
  const guide = page.getByRole('dialog', { name: 'Controls' });
  const play = guide.getByRole('button', { name: 'Play', exact: true });
  await fresh.tap();
  const warning = 'Your first clear or death replaces the level 5 save.';
  await expect(guide.getByText(warning)).toBeInViewport({ ratio: 1 });
  await expect(play).toHaveAccessibleDescription(warning);
  await expect(play).toBeInViewport({ ratio: 1 });
  await guide.getByRole('button', { name: 'Back' }).tap();
  await expect(
    page.getByRole('button', { name: /Keep kicking.*level 5/ }),
  ).toBeVisible();
  await fresh.tap();
  await play.tap();
  await runPlaying(page);
  expect((await furyState(page)).stop).toBe(0);
});
