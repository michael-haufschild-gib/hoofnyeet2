import { test } from '@playwright/test';
import { furyControls } from '../../src/controls';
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
    await expect(tip).toContainText('Full AUTO? Kick toward an enemy to fire.');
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

test('the guide banks five teeth before SPECIAL turns gold and opens fully charged with reduced motion', async ({
  page,
  context,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await prepare(context, { boot: { hold: true } });
  await page.goto('/');
  const help = page.getByRole('button', { name: 'Controls' });
  const guide = page.getByRole('dialog', { name: 'Controls' });
  await help.tap();
  const phases = await guide.evaluate((dialog) => {
    const pad = dialog.querySelector('[data-move="SPECIAL"]');
    const teeth = Array.from(dialog.querySelectorAll('.fury-grin img'));
    const full = pad?.getAnimations()[0]?.effect?.getComputedTiming().endTime;
    if (!pad || typeof full !== 'number')
      throw new Error('Missing SPECIAL charge');
    const actions = dialog.getAnimations({ subtree: true });
    return [0, full * 0.8, full].map((time) => {
      for (const action of actions) {
        action.pause();
        action.currentTime = time;
      }
      return [
        teeth.filter((tooth) => getComputedStyle(tooth).opacity === '1').length,
        getComputedStyle(pad).backgroundColor,
      ];
    });
  });
  expect(phases).toEqual([
    [0, 'rgb(121, 63, 198)'],
    [4, 'rgb(121, 63, 198)'],
    [5, 'rgb(255, 190, 30)'],
  ]);
  await guide.getByRole('button', { name: 'Back' }).tap();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await help.tap();
  await expect(guide.locator('[data-move="SPECIAL"]')).toHaveCSS(
    'background-color',
    'rgb(255, 190, 30)',
  );
  expect(
    await guide.evaluate(
      (dialog) => dialog.getAnimations({ subtree: true }).length,
    ),
  ).toBe(0);
});

test('touch New run mirrors the live pad rows through a turn and leaves the warned level 5 save intact on Back', async ({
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
  await expect(play).toHaveAccessibleDescription(warning);
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 480, height: 553 },
    { width: 480, height: 552 },
    { width: 568, height: 320 },
  ]) {
    await page.setViewportSize(viewport);
    await expect(guide.getByText(warning)).toBeInViewport({ ratio: 1 });
    await expect(play).toBeInViewport({ ratio: 1 });
    const { portrait } = furyControls({
      ...viewport,
      dpr: 1,
      safe: { top: 0, bottom: 0, left: 0, right: 0 },
    });
    const rows = await guide.evaluate((dialog) => {
      const tops = Array.from(
        dialog.querySelectorAll('li'),
        (item) => item.offsetTop,
      );
      const first = Math.min(...tops);
      return tops.map((top) => (top > first ? 2 : 1));
    });
    expect(rows).toEqual([1, portrait ? 2 : 1, 1]);
  }
  await guide.getByRole('button', { name: 'Back' }).tap();
  await expect(
    page.getByRole('button', { name: /Keep kicking.*level 5/ }),
  ).toBeVisible();
  await fresh.tap();
  await play.tap();
  await runPlaying(page);
  expect((await furyState(page)).stop).toBe(0);
});
