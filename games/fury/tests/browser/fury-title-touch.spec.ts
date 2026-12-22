import { test } from '@playwright/test';
import { furyControls } from '../../src/controls';
import { createFury } from '../../src/sim/sim';
import {
  expect,
  furyState,
  prepare,
  prepareDoubles,
  runPlaying,
} from './fury-fixtures';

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
    const pitch = page.locator('.fury-pitch');
    await expect(pitch).toBeInViewport({ ratio: 1 });
    expect((await pitch.innerText()).split('\n')).toEqual([
      'HOOF left. YEET right.',
      'Kick anything that gets close.',
      'Land 5 kicks to charge SPECIAL.',
    ]);
    const lines = await pitch.evaluate(async (el) => {
      await document.fonts.ready;
      return Math.round(
        el.clientHeight / Number.parseFloat(getComputedStyle(el).lineHeight),
      );
    });
    expect(lines).toBe(3);
    await page.getByRole('button', { name: 'Controls' }).tap();
    const guide = page.getByRole('dialog', { name: 'Controls' });
    await expect(guide).toContainText('Tap either side');
    const tip = guide.locator('.fury-charge-tip');
    await expect(tip).toContainText('Land 5 kicks. Press SPECIAL when gold.');
    await expect(tip).toContainText('Full AUTO? Kick toward an enemy to fire.');
    await expect(tip).toBeInViewport({ ratio: 1 });
    await expect(guide.locator('kbd, [aria-keyshortcuts]')).toHaveCount(0);
    await guide.getByRole('button', { name: 'Back' }).tap();
    await page.getByRole('button', { name: 'Start kicking' }).tap();
    await page.getByRole('button', { name: 'From start', exact: true }).tap();
    await expect(page.getByRole('region', { name: 'Arena' })).toBeVisible();
    await expect(guide).toHaveCount(0);
    await runPlaying(page);
    expect((await furyState(page)).step).toBe(0);
    const pads = page.locator('#fury-pads');
    await expect(pads).toContainText(
      'Tap HOOF to kick left or YEET to kick right. Land 5 kicks to charge SPECIAL.',
    );
    await expect(pads).not.toContainText(
      /keyboard|arrow|click|mouse|controller|POWER/i,
    );
  });
}

test('the four move names stay inside their own tiles on a short phone with side cutouts', async ({
  page,
  context,
  browserName,
}) => {
  // Other engines get the same 392px of poster width with their default 8px margins.
  const cdp =
    browserName === 'chromium' ? await context.newCDPSession(page) : null;
  await page.setViewportSize({ width: cdp ? 480 : 408, height: 270 });
  await cdp?.send('Emulation.setSafeAreaInsetsOverride', {
    insets: { top: 20, left: 44, bottom: 21, right: 44 },
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await prepareDoubles(context);
  await page.goto('/');
  await page.getByRole('button', { name: 'Controls' }).tap();
  const guide = page.getByRole('dialog', { name: 'Controls' });
  await expect(guide).toHaveCSS('width', '392px');
  const headings = await guide.evaluate(async (dialog) => {
    await document.fonts.ready;
    return Array.from(dialog.querySelectorAll('[data-move]'), (tile) => {
      const heading = tile.querySelector('h3');
      if (!heading) throw new Error('Missing pad name');
      const css = getComputedStyle(heading);
      const stroke = parseFloat(css.webkitTextStrokeWidth) / 2;
      const range = document.createRange();
      range.selectNodeContents(heading);
      const ink = range.getBoundingClientRect();
      const box = tile.getBoundingClientRect();
      return {
        name: heading.textContent,
        size: parseFloat(css.fontSize),
        gap: Math.min(ink.left - box.left, box.right - ink.right) - stroke,
      };
    });
  });
  expect(headings.map((h) => h.name)).toEqual([
    'HOOF',
    'POWER',
    'SPECIAL',
    'YEET',
  ]);
  for (const heading of headings) {
    expect(heading.size).toBeGreaterThanOrEqual(18);
    expect(heading.gap).toBeGreaterThanOrEqual(1);
  }
  await cdp?.detach();
});

for (const [level, cost] of [
  [1, 5],
  [30, 20],
  [200, 50],
] as const) {
  test(`the level ${level} guide fills five teeth in ${cost} steps, turns SPECIAL gold on the last hit and honours reduced motion`, async ({
    page,
    context,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const run = { ...createFury({ seed: 48 }).checkpoint, stop: level - 1 };
    await prepare(context, { boot: { hold: true }, save: { run } });
    await page.goto('/');
    if (level > 1)
      await expect(page.locator('.fury-pitch')).toContainText(
        'SPECIAL 0/' + cost,
      );
    const help = page.getByRole('button', { name: 'Controls' });
    const guide = page.getByRole('dialog', { name: 'Controls' });
    await help.tap();
    await expect(guide).toContainText(
      'Land ' + cost + ' kicks. Press SPECIAL when gold.',
    );
    const phases = await guide.evaluate((dialog, total) => {
      const pad = dialog.querySelector('[data-move="SPECIAL"]');
      const teeth = Array.from(dialog.querySelectorAll('.fury-grin img'));
      const full = pad?.getAnimations()[0]?.effect?.getComputedTiming().endTime;
      if (!pad || typeof full !== 'number')
        throw new Error('Missing SPECIAL charge');
      const actions = dialog.getAnimations({ subtree: true });
      // One count for the poster, then one per kick. Seek between the edges.
      return Array.from({ length: total + 1 }, (_, hits) => {
        const time = ((hits + 1.5) * full) / (total + 1);
        for (const action of actions) {
          action.pause();
          action.currentTime = time;
        }
        return [
          teeth.map((tooth) => {
            const style = getComputedStyle(tooth);
            if (style.maskImage === 'none')
              throw new Error('Missing tooth mask');
            return 100 - Number.parseFloat(style.maskPosition);
          }),
          getComputedStyle(pad).backgroundColor,
        ];
      });
    }, cost);
    const purple = 'rgb(121, 63, 198)';
    const parts = cost / 5;
    expect(phases).toEqual(
      Array.from({ length: cost + 1 }, (_, hits) => [
        [0, 1, 2, 3, 4].map((slot) =>
          Math.min(100, Math.max(0, ((hits - slot * parts) * 100) / parts)),
        ),
        hits === cost ? 'rgb(255, 190, 30)' : purple,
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
    if (level === 200) {
      await guide.getByRole('button', { name: 'Back' }).tap();
      await page.getByRole('button', { name: 'New run' }).tap();
      await page.getByRole('button', { name: 'From start', exact: true }).tap();
      await expect(guide).toContainText(
        'Land 5 kicks. Press SPECIAL when gold.',
      );
      await expect(guide.locator('[data-move]')).toHaveCount(3);
      await guide.getByRole('button', { name: 'Back' }).tap();
      await page.getByRole('button', { name: /Keep kicking.*level 200/ }).tap();
      await runPlaying(page);
      await expect(page.locator('#fury-pads')).toHaveText(
        'Tap HOOF to kick left or YEET to kick right. Land 50 kicks to charge SPECIAL. Tap SPECIAL when gold to hit both sides. When AUTO fills, kick toward an enemy to fire. Tap POWER to link moves. POWER with SPECIAL keeps your charge.',
      );
    }
  });
}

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
  await page.getByRole('button', { name: 'From start', exact: true }).tap();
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
        ? [['HOOF', 'YEET'], ['SPECIAL']]
        : [['HOOF', 'SPECIAL', 'YEET']],
    );
  }
  await guide.getByRole('button', { name: 'Back' }).tap();
  await expect(
    page.getByRole('button', { name: /Keep kicking.*level 5/ }),
  ).toBeVisible();
  await fresh.tap();
  await page.getByRole('button', { name: 'From start', exact: true }).tap();
  await play.tap();
  await runPlaying(page);
  expect((await furyState(page)).stop).toBe(0);
});
