import { test } from '@playwright/test';
import { createFury } from '../../src/sim/sim';
import { REALMS, standardRoute } from '../../src/sim/content/realms';
import { venueAt } from '../../src/sim/content/venues';
import { FEATS } from '../../src/sim/gear/feats';
import { stampId, gradeId } from '../../src/sim/gear/tour';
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
  const free = page.getByRole('button', { name: 'Free Play' });
  await expect(free).toHaveText(/Free Play.*1–200/);
  await expect(page.locator('.fury-start')).not.toContainText(/Daily|7,935/);
  await free.press('Enter');
  const field = page.getByRole('spinbutton', { name: 'Level' });
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('1');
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
  const camera = page.locator('.fury-film svg > g[transform]');
  const zoom = () =>
    camera.evaluate((g) =>
      g instanceof SVGGraphicsElement ? (g.getCTM()?.a ?? 0) : 0,
    );
  const initial = await zoom();
  expect(initial).toBeGreaterThan(0);
  await resume.click();
  await expect.poll(zoom).toBeGreaterThan(initial);
  await page.getByRole('button', { name: 'Pause cartoon' }).click();
  await expect(resume).toBeVisible();
  const at = await zoom();
  await page.getByRole('button', { name: 'Controls' }).click();
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: /Rap sheet/ }).click();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(resume).toBeVisible();
  expect(await zoom()).toBe(at);
  await expect(page.getByRole('region', { name: 'Arena' })).toHaveCount(0);
});

test('the rap sheet preserves the best rank, names missing charges and returns focus after a rotated read', async ({
  page,
  context,
}) => {
  const run = createFury({ seed: 11 }).checkpoint;
  run.stop = 24;
  await prepare(context, {
    save: {
      run,
      feats: [
        'paste',
        stampId('farm'),
        gradeId('farm', 'S'),
        gradeId('farm', 'B'),
      ],
    },
    boot: { hold: true },
  });
  await page.goto('/');
  await expect(page.locator('.fury-postcard b')).toHaveText(
    venueAt(standardRoute(), run.stop).title,
  );
  await page.setViewportSize({ width: 320, height: 568 });
  const open = page.getByRole('button', { name: /Rap sheet/ });
  await open.press('Enter');
  const sheet = page.getByRole('dialog', { name: 'Rap sheet' });
  const back = sheet.getByRole('button', { name: 'Back' });
  await expect(back).toBeFocused();
  const cards = sheet.getByRole('listitem');
  await expect(cards).toHaveCount(REALMS.length);
  await expect(cards.first()).toContainText('Best rank S');
  await expect(cards.first()).toContainText('Souvenir collected');
  await expect(cards.last()).toContainText('No souvenir yet');
  await expect(sheet).toContainText(
    '1 of ' + REALMS.length + ' worlds at rank S',
  );
  await back.press('End');
  await expect(cards.last()).toBeInViewport({ ratio: 1 });
  await expect(back).toBeInViewport({ ratio: 1 });
  const charges = sheet.getByRole('button', {
    name: 'Offences 1/' + FEATS.length,
  });
  await charges.press('Enter');
  await expect(charges).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => sheet.evaluate((el) => el.scrollTop)).toBe(0);
  await expect(cards).toHaveCount(FEATS.length);
  await expect(cards.first()).toContainText('Paste Maker');
  await expect(cards.first()).toContainText('On record');
  await expect(cards.last()).toContainText('Not earned');
  await page.setViewportSize({ width: 568, height: 320 });
  await charges.press('End');
  await expect(cards.last()).toBeInViewport({ ratio: 1 });
  await expect(back).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
  await expect(page.getByRole('region', { name: 'Arena' })).toHaveCount(0);
});
