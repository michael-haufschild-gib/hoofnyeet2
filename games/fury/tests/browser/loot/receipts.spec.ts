import { expect, test, type Locator } from '@playwright/test';
import { mountStandardPad, sampleFramePad } from '../arena/controller';
import {
  continueToTray,
  FIFTH_LEVEL,
  furyState,
  picturesLoaded,
  prepare,
  runPlaying,
  seekTick,
  startRun,
  thumbViewports,
} from '../fury-fixtures';
import { fifthFuneral } from './booth';

function retryScore(report: Locator) {
  return report
    .locator('.fury-records > div')
    .filter({ hasText: 'Retry score' })
    .locator('dd');
}

test('a new record keeps the run total separate from what a geared rematch actually restores', async ({
  page,
}) => {
  const results = await fifthFuneral(page);
  const report = results.getByRole('region', { name: 'Coroner’s report' });
  const again = results.getByRole('button', { name: /^Again/ });
  await expect(report.locator('.fury-score small')).toContainText(
    'New record!',
  );
  const dead = await furyState(page);
  expect(dead.tally.score).toBeGreaterThan(FIFTH_LEVEL.tally.score);
  await expect(report.locator('.fury-score')).toContainText(
    dead.tally.score.toLocaleString('en-US'),
  );
  await expect(retryScore(report)).toHaveText('8,211');
  await expect(report.locator('.fury-records dd').first()).toHaveText(
    dead.tally.kills.toLocaleString('en-US'),
  );
  await expect(report.locator('.fury-records dt')).toHaveText([
    'Kills',
    'Combo',
    'Perfect',
    'Retry score',
    'Style',
    'Deaths',
  ]);
  await expect(again).toContainText('perks kept');
  await expect(again).toBeFocused();
  const stamp = report.locator('.fury-hoofprint');
  await expect(stamp).toHaveCSS('animation-name', 'fury-counterstamp');
  await expect(stamp).toHaveCSS('animation-iteration-count', '1');
  await expect(stamp).toHaveCSS(
    'animation-delay',
    await report
      .locator('.fury-plate span')
      .first()
      .evaluate((text) => getComputedStyle(text).animationDelay),
  );
  await expect(report.locator('.fury-spatter')).toHaveCSS(
    'animation-name',
    'fury-ink-spit',
  );
  await picturesLoaded(page);
  for (const size of [...thumbViewports, { width: 1280, height: 800 }]) {
    await page.setViewportSize(size);
    await expect(retryScore(report)).toBeInViewport({ ratio: 1 });
    await expect(again).toBeInViewport({ ratio: 1 });
    const splitLines = await report
      .locator('.fury-records dt, .fury-records dd')
      .evaluateAll((cells) =>
        cells
          .filter(
            (cell) =>
              cell.scrollWidth > cell.clientWidth + 1 ||
              cell.clientHeight >
                parseFloat(getComputedStyle(cell).lineHeight) + 1,
          )
          .map((cell) => cell.textContent),
      );
    expect(splitLines).toEqual([]);
  }
  await page.keyboard.press('Enter');
  await runPlaying(page);
  expect(await furyState(page)).toMatchObject({
    stop: FIFTH_LEVEL.stop,
    perks: FIFTH_LEVEL.perks,
    tally: { score: 8211 },
  });
});

// Confirm can buy a perk before the first arrow. A lesson or a bribe owns its own focus.
async function cut(cards: Locator) {
  return cards.evaluateAll((tickets) =>
    tickets.map((ticket) => {
      const art = ticket.querySelector('.fury-prize-art');
      if (!art) throw new Error('Missing ticket art');
      return getComputedStyle(art, '::before').backgroundColor;
    }),
  );
}

const ink = 'rgb(41, 13, 36)';
const nick = 'rgb(182, 19, 58)';

test('a bare confirm takes the marked ticket even on a tray headed by a POWER lesson', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const { state } = await continueToTray(page, 18);
  const tray = page.locator('.fury-perks');
  const cards = tray.locator('.fury-perk');
  const quiet = state.offer.map(() => ink);
  const first = [nick, ...quiet.slice(1)];
  await expect(tray).toBeFocused();
  expect(await cut(cards)).toEqual(first);
  await page.keyboard.press('ArrowRight');
  await expect(tray.locator('.fury-unlock')).toBeFocused();
  expect(await cut(cards)).toEqual(quiet);
  await page.keyboard.press('ArrowRight');
  await expect(cards.first()).toBeFocused();
  expect(await cut(cards)).toEqual(first);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Back to the violence' }).click();
  await expect(tray).toBeFocused();
  expect(await cut(cards)).toEqual(first);
  await page.keyboard.press('Enter');
  expect((await furyState(page)).perks.at(-1)).toBe(state.offer[0]);
});

const touch = test.extend({
  hasTouch: true,
  viewport: { width: 320, height: 568 },
});

touch(
  'an empty saddle offers full health on first death and no false perks or new stamp in reduced motion',
  async ({ page, context }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await prepare(context, { boot: { hold: true, seed: 11 } });
    await page.goto('/');
    await startRun(page);
    await seekTick(page, 5000);
    const report = page.getByRole('region', { name: 'Coroner’s report' });
    const again = page.getByRole('button', { name: /^Again/ });
    await expect(again).toContainText('Level 1 · full health');
    await expect(retryScore(report)).toHaveText('0');
    await expect(report.locator('.fury-records dt').first()).toHaveText(
      'Kills',
    );
    await expect(report.locator('.fury-records dd').first()).toHaveText('0');
    await expect(report.locator('.fury-hoofprint')).toHaveCSS(
      'animation-name',
      'none',
    );
    await expect(report.getByText('B.R.B.', { exact: true })).toBeInViewport();
    await again.tap();
    await runPlaying(page);
    expect(await furyState(page)).toMatchObject({
      stop: 0,
      perks: [],
      goTick: 504,
      tally: { score: 0 },
    });
  },
);

touch(
  'three untouched offers stay neutral, then only the steered card bleeds at both thumb orientations',
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mountStandardPad(page);
    await continueToTray(page, 0);
    const cards = page.locator('button.fury-perk');
    expect(await cut(cards)).toEqual([ink, ink, ink]);
    await sampleFramePad(page);
    for (let i = 0; i < 2; i++) {
      await sampleFramePad(page, 15);
      await sampleFramePad(page);
    }
    await expect(cards.nth(1)).toBeFocused();
    for (const size of [
      { width: 390, height: 844 },
      { width: 568, height: 320 },
    ]) {
      await page.setViewportSize(size);
      expect(await cut(cards)).toEqual([ink, nick, ink]);
    }
    const motion = await cards
      .nth(1)
      .locator('.fury-prize-art')
      .evaluate((art) => getComputedStyle(art, '::before').animationName);
    expect(motion).toBe('none');
    await sampleFramePad(page, 0);
    await sampleFramePad(page);
    expect(await furyState(page)).toMatchObject({
      phase: 'travel',
      perks: ['rubber'],
    });
  },
);
