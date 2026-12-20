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
    await expect(tip).toContainText('Land 20 kicks. Press SPECIAL when gold.');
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

test('the guide fills five teeth in twenty quarter steps, turns SPECIAL gold on the twentieth and skips the wait with reduced motion', async ({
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
    // One count for the poster, then twenty kicks. Seek between the edges.
    return Array.from({ length: 21 }, (_, hits) => {
      const time = ((hits + 1.5) * full) / 21;
      for (const action of actions) {
        action.pause();
        action.currentTime = time;
      }
      return [
        teeth.map((tooth) => {
          const style = getComputedStyle(tooth);
          if (style.maskImage === 'none') throw new Error('Missing tooth mask');
          return 100 - Number.parseFloat(style.maskPosition);
        }),
        getComputedStyle(pad).backgroundColor,
      ];
    });
  });
  const purple = 'rgb(121, 63, 198)';
  expect(phases).toEqual(
    Array.from({ length: 21 }, (_, hits) => [
      [0, 4, 8, 12, 16].map((start) =>
        Math.min(100, Math.max(0, (hits - start) * 25)),
      ),
      hits === 20 ? 'rgb(255, 190, 30)' : purple,
    ]),
  );
  await guide.getByRole('button', { name: 'Back' }).tap();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await help.tap();
  await expect(guide.locator('[data-move="SPECIAL"]')).toHaveCSS(
    'background-color',
    'rgb(255, 190, 30)',
  );
  expect(
    await guide
      .locator('.fury-grin img')
      .evaluateAll((teeth) =>
        teeth.map((tooth) =>
          Number.parseFloat(getComputedStyle(tooth).maskPosition),
        ),
      ),
  ).toEqual([0, 0, 0, 0, 0]);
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
      const pads = Array.from(dialog.querySelectorAll('li'), (item) => ({
        name: item.dataset.move,
        x: item.offsetLeft,
        y: item.offsetTop,
      }));
      const tops = [...new Set(pads.map((pad) => pad.y))].sort((a, b) => a - b);
      return tops.map((top) =>
        pads
          .filter((pad) => pad.y === top)
          .sort((a, b) => a.x - b.x)
          .map((pad) => pad.name),
      );
    });
    expect(rows).toEqual(
      portrait
        ? [
            ['HOOF', 'YEET'],
            ['POWER', 'SPECIAL'],
          ]
        : [['HOOF', 'POWER', 'SPECIAL', 'YEET']],
    );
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
