import { test, expect, type Page } from '@playwright/test';
import {
  prepare,
  runPlaying,
  storedFury,
  seekTick,
  furyState,
} from '../fury-fixtures';

const phone = test.extend({
  hasTouch: true,
  viewport: { width: 320, height: 568 },
});

async function lobby(page: Page, motor: boolean) {
  await prepare(page.context(), {
    boot: { hold: true, seed: 11 },
    save: { tutorialDone: true },
  });
  await page.addInitScript((supported) => {
    const pulses: number[] = [];
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      value: supported
        ? (ms: number) => {
            pulses.push(ms);
            document.documentElement.dataset.pulses = JSON.stringify(pulses);
            return true;
          }
        : undefined,
    });
  }, motor);
  await page.goto('/');
  await expect(
    page.getByRole('button', { name: 'Free Play', exact: true }),
  ).toBeVisible();
}

async function controls(page: Page) {
  await page.getByRole('button', { name: 'Controls', exact: true }).click();
  const guide = page.getByRole('dialog', { name: 'Controls', exact: true });
  await expect(guide).toBeVisible();
  return guide;
}

async function hand(page: Page) {
  const guide = await controls(page);
  const toggle = guide.getByRole('switch', { name: 'Vibration', exact: true });
  await expect(toggle).toBeVisible();
  const box = await toggle.boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(44);
  expect(box?.width).toBeGreaterThanOrEqual(44);
  // Wait for the rotated poster to unfold before measuring its final footprint.
  await expect
    .poll(() => guide.evaluate((g) => g.scrollWidth - g.clientWidth))
    .toBeLessThanOrEqual(1);
  return {
    guide,
    toggle,
    back: guide.getByRole('button', { name: 'Back', exact: true }),
  };
}

async function fight(page: Page) {
  await page.getByRole('button', { name: 'Free Play', exact: true }).click();
  await page.getByRole('button', { name: 'Play level 1', exact: true }).click();
  await runPlaying(page);
}

phone(
  'a phone keeps vibration separate from the sound mix and Free Play through rotation, pause and reload',
  async ({ page }) => {
    await lobby(page, true);
    const original = await storedFury(page);
    const first = await hand(page);
    await expect(first.toggle).toBeChecked();
    await first.toggle.click();
    await expect(first.toggle).not.toBeChecked();
    await first.back.click();
    await expect(first.guide).not.toBeVisible();
    await page.reload();
    const second = await hand(page);
    await expect(second.toggle).not.toBeChecked();
    await second.back.click();
    await fight(page);
    await seekTick(page, 190);
    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    await page.setViewportSize({ width: 568, height: 320 });
    const paused = await hand(page);
    await expect(paused.toggle).not.toBeChecked();
    await paused.toggle.press('Space');
    await expect(paused.toggle).toBeChecked();
    await paused.back.click();
    await page.getByRole('button', { name: 'Back to the violence' }).click();
    await runPlaying(page);
    await expect(page.locator('html')).not.toHaveAttribute('data-pulses', /.+/);
    await seekTick(page, 780);
    expect((await furyState(page)).tally.hurts).toBe(2);
    await expect(page.locator('html')).toHaveAttribute('data-pulses', '[18]');
    await seekTick(page, 1100);
    expect((await furyState(page)).phase).toBe('dead');
    await expect(page.locator('html')).toHaveAttribute(
      'data-pulses',
      '[18,18]',
    );
    expect(await storedFury(page)).toBe(original);
    await page.reload();
    const again = await hand(page);
    await expect(again.toggle).toBeChecked();
    expect(await storedFury(page)).toBe(original);
  },
);

phone(
  'a disabled vibration switch silences real impacts through defeat and leaves sound enabled',
  async ({ page }) => {
    await lobby(page, true);
    const { toggle, back } = await hand(page);
    await toggle.click();
    await back.click();
    await fight(page);
    await seekTick(page, 4100);
    expect((await furyState(page)).phase).toBe('dead');
    await expect(page.locator('html')).not.toHaveAttribute('data-pulses', /.+/);
    expect(JSON.parse((await storedFury(page)) ?? '{}').data.effects).toBe(
      true,
    );
  },
);

phone(
  'a mobile browser without a vibration API keeps its ordinary Controls poster and Back button',
  async ({ page }) => {
    await lobby(page, false);
    const guide = await controls(page);
    await expect(guide.getByRole('switch')).toHaveCount(0);
    await guide.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(guide).not.toBeVisible();
  },
);

test('a desktop browser exposing the vibration API still shows key settings without a phone switch', async ({
  page,
}) => {
  await lobby(page, true);
  const guide = await controls(page);
  await expect(guide.getByRole('switch')).toHaveCount(0);
  await expect(guide.locator('.fury-key-switch')).toBeVisible();
});
