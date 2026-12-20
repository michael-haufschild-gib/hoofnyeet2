import { test, type Page } from '@playwright/test';
import { powerCount } from '../../../src/sim/types/footwork';
import { furyClock } from '../../../src/sim/clock';
import {
  expect,
  furyState,
  prepare,
  runPlaying,
  seekTick,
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

test('Free Play rejects out-of-range levels, remembers the guide choice and launches level 200 without replacing a save', async ({
  page,
}) => {
  const { held } = await titleWithSave(page);
  const open = page.getByRole('button', { name: 'Free Play' });
  await open.click();
  const gate = page.getByRole('dialog', { name: 'Free Play' });
  const spin = gate.getByRole('spinbutton', { name: 'Level' });
  const scrub = gate.getByRole('slider');
  await expect(
    gate.getByRole('button', { name: 'Previous level' }),
  ).toBeDisabled();
  for (const raw of ['', '0', '1.5', '201']) {
    await spin.fill(raw);
    await expect(spin).toHaveAttribute('aria-invalid', 'true');
    await expect(
      gate.getByRole('button', { name: 'Choose a level' }),
    ).toBeDisabled();
    await page.keyboard.press('Enter');
    await expect(gate).toBeVisible();
  }
  await scrub.press('End');
  await expect(spin).toHaveValue('200');
  await expect(gate.getByRole('button', { name: 'Next level' })).toBeDisabled();
  await scrub.press('Home');
  await expect(spin).toHaveValue('1');
  await spin.fill('199');
  await spin.press('ArrowUp');
  await expect(scrub).toHaveValue('200');
  await spin.press('Enter');
  const guide = page.getByRole('dialog', { name: 'Controls' });
  await expect(guide).not.toContainText(/replaces/);
  await expect(guide).toContainText('Land 50 kicks.');
  await expect(guide.locator('[data-move]')).toHaveCount(4);
  await page.keyboard.press('Escape');
  await expect(spin).toHaveValue('200');
  await spin.press('Enter');
  await guide.getByRole('button', { name: 'Play', exact: true }).press('Enter');
  await runPlaying(page);
  const s = await furyState(page);
  expect(s.stop).toBe(199);
  expect(s.perks.length).toBeGreaterThan(45);
  expect(powerCount(s.seed, s.stop)).toBeGreaterThan(40);
  expect(furyClock(s)).toEqual({ runTicks: 0, levelTicks: 0, partial: false });
  await seekTick(page, 120);
  await page.getByRole('button', { name: 'Pause' }).click();
  const pause = page.getByRole('dialog', { name: 'Paused' });
  await expect(pause).toContainText('Free Play · Level 200');
  await expect(pause.locator('.fury-splits dd')).toHaveText([
    '0:01.000',
    '0:01.000',
  ]);
  await pause.getByRole('button', { name: 'Flee to the title' }).click();
  await expect(open).toBeVisible();
  expect(await storedFury(page)).toBe(held);
});

touch(
  'Free Play fits a small phone in both orientations and starts level 129 without a guide or a new save',
  async ({ page, context }) => {
    await prepare(context, { boot: { seed: 11, hold: true } });
    await page.goto('/');
    const open = page.getByRole('button', { name: 'Free Play' });
    await expect(open).toBeVisible();
    const before = await storedFury(page);
    await open.tap();
    const modal = page.getByRole('dialog', { name: 'Free Play' });
    const spin = modal.getByRole('spinbutton');
    await expect(spin).not.toBeFocused();
    await spin.fill('129');
    await modal.getByRole('button', { name: 'Next level' }).tap();
    await expect(spin).toHaveValue('130');
    await modal.getByRole('button', { name: 'Previous level' }).tap();
    await expect(modal.getByRole('slider')).toHaveValue('129');
    const play = modal.getByRole('button', { name: 'Play level 129' });
    for (const [width, height] of [
      [320, 480],
      [568, 320],
      [844, 390],
      [390, 844],
    ] as const) {
      await page.setViewportSize({ width, height });
      await expect(play).toBeInViewport({ ratio: 1 });
      await expect(modal.getByRole('button', { name: 'Back' })).toBeInViewport({
        ratio: 1,
      });
      await expect
        .poll(() =>
          modal.evaluate((node) => [
            node.scrollWidth - node.clientWidth,
            node.scrollHeight - node.clientHeight,
          ]),
        )
        .toEqual([0, 0]);
    }
    await play.tap();
    await runPlaying(page);
    const s = await furyState(page);
    expect(s.stop).toBe(128);
    expect(s.perks.length).toBe(60);
    expect(powerCount(s.seed, s.stop)).toBe(31);
    await page.getByRole('button', { name: 'Pause' }).tap();
    await page.getByRole('button', { name: 'Flee to the title' }).tap();
    await expect(open).toBeVisible();
    expect(await storedFury(page)).toBe(before);
  },
);
