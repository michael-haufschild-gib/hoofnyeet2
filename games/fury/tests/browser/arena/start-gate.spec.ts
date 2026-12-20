import { test, type Page } from '@playwright/test';
import { powerCount } from '../../../src/sim/types/footwork';
import { furyClock } from '../../../src/sim/clock';
import {
  expect,
  furyState,
  prepare,
  runPlaying,
  storedFury,
  FIFTH_LEVEL,
} from '../fury-fixtures';

const starts = ['From start', 'Give me a challenge', 'Give me a stroke'];

async function titleWithSave(page: Page) {
  await prepare(page.context(), {
    save: { run: FIFTH_LEVEL },
    boot: { seed: 11, hold: true },
  });
  await page.goto('/');
  const button = page.getByRole('button', { name: 'New run', exact: true });
  await expect(button).toBeVisible();
  const held = await storedFury(page);
  return { button, held };
}

test('all three tickets fit short phones and keep the title save and focus on cancellation', async ({
  page,
}) => {
  const { button, held } = await titleWithSave(page);
  await button.click();
  const gate = page.getByRole('dialog', { name: 'New run' });
  const tickets = gate.locator('.fury-admit');
  await expect(tickets.locator('b')).toHaveText(starts);
  await expect(tickets.locator('strong')).toHaveText(['01', '16', '25']);
  await expect(tickets.first()).toBeFocused();
  for (const [width, height] of [
    [320, 480],
    [568, 320],
    [390, 844],
    [844, 390],
    [1280, 720],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(gate.getByRole('button', { name: 'Back' })).toBeInViewport({
      ratio: 1,
    });
    for (const ticket of await tickets.all())
      await expect(ticket).toBeInViewport({ ratio: 1 });
    const sizes = await gate.evaluate((node) => {
      const bad = [...node.querySelectorAll('button,b,small')].filter(
        (item) => item.scrollWidth > item.clientWidth + 1,
      );
      return [
        node.scrollHeight - node.clientHeight,
        node.scrollWidth - node.clientWidth,
        bad.length,
      ];
    });
    expect(sizes).toEqual([0, 0, 0]);
  }
  await page.keyboard.press('ArrowUp');
  await expect(gate.getByRole('button', { name: 'Back' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();
  expect(await storedFury(page)).toBe(held);
});

for (const [stop, count, cost] of [
  [15, 0, 10],
  [24, 2, 15],
] as const) {
  test(`level ${stop + 1} previews its own controls and replaces no save on an early exit`, async ({
    page,
  }) => {
    const { button, held } = await titleWithSave(page);
    await button.press('Enter');
    const gate = page.getByRole('dialog', { name: 'New run' });
    await page.keyboard.press('ArrowDown');
    if (count) await page.keyboard.press('ArrowDown');
    const ticket = gate.getByRole('button', {
      name: count ? 'Give me a stroke' : 'Give me a challenge',
    });
    await expect(ticket).toBeFocused();
    await page.keyboard.press('Enter');
    const guide = page.getByRole('dialog', { name: 'Controls' });
    await expect(guide).toContainText('Land ' + cost + ' kicks.');
    await expect(guide).toContainText('replaces the level 5 save.');
    await expect(guide.locator('[data-move]')).toHaveCount(count ? 4 : 3);
    await page.keyboard.press('Enter');
    await runPlaying(page);
    const s = await furyState(page);
    expect(s.stop).toBe(stop);
    expect(s.tutorial).toBe(false);
    expect(s.perks.length).toBeGreaterThanOrEqual(stop);
    expect(powerCount(s.seed, s.stop)).toBe(count);
    expect(s.tally.score).toBe(0);
    expect(s.checkpoint).not.toHaveProperty('pending');
    expect(furyClock(s)).toEqual({
      runTicks: 0,
      levelTicks: 0,
      partial: true,
    });
    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    await page.getByRole('button', { name: 'Flee to the title' }).click();
    await expect(
      page.getByRole('button', { name: /Keep kicking.*level 5/ }),
    ).toBeVisible();
    const saved = await storedFury(page);
    expect(JSON.parse(saved ?? '{}').data.run).toEqual(
      JSON.parse(held ?? '{}').data.run,
    );
  });
}

const touch = test.extend({
  hasTouch: true,
  viewport: { width: 320, height: 568 },
});
touch(
  'the third ticket starts level 25 with the fourth pad and no extra confirmation',
  async ({ page, context }) => {
    await prepare(context, { boot: { seed: 11, hold: true } });
    await page.goto('/');
    await page.getByRole('button', { name: 'Start kicking' }).tap();
    await page.getByRole('button', { name: 'Give me a stroke' }).tap();
    await runPlaying(page);
    await expect(page.locator('#fury-pads')).toContainText('Tap POWER');
    expect((await furyState(page)).stop).toBe(24);
  },
);
