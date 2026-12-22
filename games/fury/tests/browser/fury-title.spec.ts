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
import { mountStandardPad, sampleDrillPad } from './arena/controller';

test('a fresh desktop game teaches every move before play and consumes no presses from the controls dialog', async ({
  page,
  context,
}) => {
  await prepare(context, { boot: { hold: true } });
  await page.goto('/');
  const start = page.getByRole('button', { name: 'Start kicking' });
  await expect(page.locator('.fury-pitch')).toContainText(
    'Land 5 kicks to charge SPECIAL.',
  );
  await start.focus();
  await page.keyboard.down('Enter');
  const first = page.getByRole('button', { name: 'From start', exact: true });
  await expect(first).toBeFocused();
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(first).toBeFocused();
  await page.keyboard.down('Enter');
  const guide = page.getByRole('dialog', { name: 'Controls' });
  const play = guide.getByRole('button', { name: 'Play', exact: true });
  await expect(play).toBeFocused();
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(play).toBeFocused();
  await expect(guide.getByRole('heading', { level: 3 })).toHaveText([
    'HOOF',
    'SPECIAL',
    'YEET',
  ]);
  await expect(guide.locator('kbd')).toHaveText(['A', '←', 'W', '↑', 'D', '→']);
  await expect(guide.getByRole('listitem')).toHaveText([
    /Left click/,
    /Middle click/,
    /Right click/,
  ]);
  await expect(guide).toContainText('Arrow keys, A W D or mouse buttons.');
  await expect(guide.locator('.fury-grin img')).toHaveCount(5);
  await expect(guide).toContainText('Land 5 kicks. Press SPECIAL when gold.');
  await expect(guide).toContainText('Full AUTO? Kick toward an enemy to fire.');
  for (const key of ['ArrowUp', 'a', 'w', 'd']) await page.keyboard.press(key);
  await expect(guide).toBeVisible();
  await expect(page.getByRole('region', { name: 'Arena' })).toHaveCount(0);
  expect(
    await page.evaluate(() => window.__kiln?.run.status.get().kind ?? 'idle'),
  ).toBe('idle');
  await page.keyboard.press('Escape');
  await expect(start).toBeFocused();
  await start.click();
  await first.click();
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
  const rule = 'PERFECT hits & combos fill RAGE. Then RAMPAGE!';
  await expect(guide).toContainText(rule);
  await expect(guide.getByRole('button', { name: 'Play' })).toHaveCount(0);
  await guide.getByRole('button', { name: 'Back' }).click();
  await expect(help).toBeFocused();
  await page.getByRole('button', { name: 'Start kicking' }).click();
  await page.getByRole('button', { name: 'From start', exact: true }).click();
  await expect(guide).toBeVisible();
  await expect(guide).not.toContainText(rule);
  await guide.getByRole('button', { name: 'Play', exact: true }).click();
  await runPlaying(page);
  await page.getByRole('button', { name: 'Pause' }).click();
  await help.press('Enter');
  await expect(guide).toBeVisible();
  await expect(guide).toContainText(rule);
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
  expect(await page.evaluate(() => window.__kiln?.run.status.get().kind)).toBe(
    'paused',
  );
  await page.getByRole('button', { name: 'Back to the violence' }).click();
  await runPlaying(page);
  await seekTick(page, 8);
  expect((await furyState(page)).step).toBe(8);
  expect(await applied(page)).toEqual(['cancel']);
});

test('the desktop guide keeps all three starting controls and Play reachable in short and narrow windows', async ({
  page,
  context,
}) => {
  await prepare(context, {});
  await page.goto('/');
  await page.getByRole('button', { name: 'Start kicking' }).click();
  await page.getByRole('button', { name: 'From start', exact: true }).click();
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
    await expect(guide.getByText('Left click')).toBeInViewport({ ratio: 1 });
    await expect(guide.getByText('Right click')).toBeInViewport({ ratio: 1 });
    await expect(guide).not.toContainText('POWER');
    await expect(guide.getByText('Middle click')).toBeInViewport({ ratio: 1 });
    await expect(guide.locator('.fury-charge-tip')).toBeInViewport({
      ratio: 1,
    });
    await expect
      .poll(() => guide.evaluate((el) => el.scrollWidth - el.clientWidth))
      .toBe(0);
  }
});

test('Free Play replaces historical Daily results and returns focus without changing the campaign', async ({
  page,
  context,
}) => {
  await prepare(context, {
    save: { daily: { day: '2040-06-10', score: 7935 } },
  });
  await page.goto('/');
  const free = page.getByRole('button', { name: 'Free Play', exact: true });
  await expect(free).toHaveText('Free Play');
  await expect(page.locator('.fury-start')).not.toContainText(/Daily|7,935/);
  await free.press('Enter');
  const field = page.getByRole('spinbutton', { name: 'Level' });
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('1');
  const levels = page.getByRole('slider', { name: 'Scrub levels' });
  await expect(levels).toHaveAttribute('min', '1');
  await expect(levels).toHaveAttribute('max', '200');
  await field.press('Escape');
  await expect(free).toBeFocused();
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

test('a returning player can reach every title action at narrow and short sizes while the cartoon stays above the start button on a phone', async ({
  page,
  context,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.setFixedTime(new Date('2040-06-10T14:30:00Z'));
  const run = createFury({ seed: 13 }).checkpoint;
  run.stop = 15;
  await prepare(context, {
    save: {
      run,
      best: 435_286,
      bestCombo: 121,
      bestWorlds: 15,
      kills: 14_233,
      daily: { day: '2040-06-10', score: 438_036 },
    },
    boot: { hold: true },
  });
  await page.goto('/');
  // The returning player may still owe Firefox a gesture on this visit.
  await page.setViewportSize({ width: 320, height: 568 });
  for (const name of [
    /^Music (on|tap to enable)$/,
    /^Sound (on|tap to enable)$/,
  ]) {
    await expect(page.getByRole('button', { name })).toBeInViewport({
      ratio: 1,
    });
  }
  await page.getByRole('button', { name: 'Controls', exact: true }).click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  const keep = page.getByRole('button', { name: /Keep kicking.*level 16/ });
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 568, height: 320 },
    { width: 390, height: 844 },
    { width: 1280, height: 720 },
  ]) {
    await page.setViewportSize(viewport);
    await expect(keep).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: 'New run' })).toBeInViewport({
      ratio: 1,
    });
    await expect(
      page.getByRole('button', { name: 'Free Play' }),
    ).toBeInViewport({ ratio: 1 });
    for (const name of [
      'Controls',
      'Music on',
      'Sound on',
      /Rap sheet/,
      'Pause cartoon',
    ]) {
      await expect(page.getByRole('button', { name })).toBeInViewport({
        ratio: 1,
      });
    }
    const title = page.locator('.fury-title');
    await expect
      .poll(() =>
        title.evaluate((el) => [
          el.scrollWidth - el.clientWidth,
          el.scrollHeight - el.clientHeight,
        ]),
      )
      .toEqual([0, 0]);
    if (viewport.width < viewport.height) {
      const edge = await page.locator('.fury-film svg').evaluate((stage) => {
        const matrix =
          stage instanceof SVGSVGElement ? stage.getScreenCTM() : null;
        if (!matrix) throw new Error('The title is not on screen');
        return new DOMPoint(480, 554).matrixTransform(matrix).y;
      });
      const button = await keep.boundingBox();
      expect(edge).toBeLessThan(button?.y ?? 0);
    }
  }
});

test('reduced motion opens the title on a still cel and the player can roll and pause the cartoon without starting a run', async ({
  page,
  context,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await prepare(context, {});
  await page.goto('/');
  const resume = page.getByRole('button', { name: 'Resume cartoon' });
  await expect(resume).toBeVisible();
  const heading = page.locator('.fury-title-head');
  await expect(heading.getByRole('img')).toHaveAccessibleName('Hoof & Yeet');
  const print = heading.locator('img');
  await expect(print).toHaveCount(3);
  const stars = () =>
    print.evaluateAll((paint) =>
      paint.slice(1).map((piece) => getComputedStyle(piece).transform),
    );
  const home = await stars();
  const camera = page.locator('.fury-film svg > g[transform]');
  const zoom = () =>
    camera.evaluate((g) =>
      g instanceof SVGGraphicsElement ? (g.getCTM()?.a ?? 0) : 0,
    );
  const initial = await zoom();
  expect(initial).toBeGreaterThan(0);
  await resume.click();
  await expect.poll(zoom).toBeGreaterThan(initial);
  await expect.poll(stars).not.toEqual(home);
  await page.getByRole('button', { name: 'Pause cartoon' }).click();
  await expect(resume).toBeVisible();
  const at = await zoom();
  const held = await stars();
  await page.getByRole('button', { name: 'Controls' }).click();
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: /Rap sheet/ }).click();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(resume).toBeVisible();
  expect(await zoom()).toBe(at);
  expect(await stars()).toEqual(held);
  await expect(page.getByRole('region', { name: 'Arena' })).toHaveCount(0);
});

test('the title rests between complete bills and the first D-pad step wakes the film and focuses Start', async ({
  page,
  context,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await prepare(context, {});
  await mountStandardPad(page);
  await page.clock.install();
  await page.goto('/');
  const start = page.getByRole('button', { name: 'Start kicking' });
  const camera = page.locator('.fury-film svg > g[transform]');
  await expect(start).toBeVisible();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await sampleDrillPad(page);
  // Step at the projector's hitch cap through all three tickets.
  for (let i = 0; i < 116; i++) await page.clock.fastForward(200);
  const home = 'translate(480 320) scale(1) translate(-480 -320)';
  await expect(camera).toHaveAttribute('transform', home);
  // The longest home framing in a running ticket lasts less than 2.1 seconds.
  for (let i = 0; i < 3; i++) {
    await page.clock.runFor(700);
    await expect(camera).toHaveAttribute('transform', home);
  }
  await expect(
    page.getByRole('button', { name: 'Pause cartoon' }),
  ).toBeVisible();
  await sampleDrillPad(page, 13);
  await expect(start).toBeFocused();
  await sampleDrillPad(page);
  await expect(camera).not.toHaveAttribute('transform', home);
  await sampleDrillPad(page, 0);
  const first = page.getByRole('button', { name: 'From start', exact: true });
  await expect(first).toBeFocused();
});
