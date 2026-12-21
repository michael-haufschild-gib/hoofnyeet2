import { expect, test, type Locator, type Page } from '@playwright/test';
import { createFury } from '../../../src/sim/sim';
import { PERK_IDS } from '../../../src/sim/types/perk-ids';
import {
  keepKickingWithPad,
  mountStandardPad,
  sampleFramePad as sample,
} from '../arena/controller';
import {
  FIFTH_LEVEL,
  furyState,
  prepare,
  runPlaying,
  seekTick,
  storedFury,
} from '../fury-fixtures';
import { fourTickets, prizeBooth } from './booth';

async function press(page: Page, ...buttons: number[]) {
  await sample(page, ...buttons);
  await sample(page);
}

async function openWithPad(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  for (let step = 0; step < 12; step++) {
    if (await target.evaluate((node) => node.matches(':focus'))) break;
    await press(page, 15);
  }
  await expect(target).toBeFocused();
  await press(page, 0);
}

async function title(page: Page) {
  await prepare(page.context(), {
    save: { run: FIFTH_LEVEL },
    boot: { seed: 11, hold: true },
  });
  await mountStandardPad(page);
  await page.goto('/');
  await expect(
    page.getByRole('button', { name: /Keep kicking/ }),
  ).toBeVisible();
  return storedFury(page);
}

test('an unpolled A cannot dismiss Pause on Escape or buy a card on Resume, but the next press picks once', async ({
  page,
}) => {
  await mountStandardPad(page);
  const { prizes } = await prizeBooth(page, fourTickets());
  const before = await furyState(page);
  const resume = page.getByRole('button', { name: 'Back to the violence' });
  // Change the device state before the activating event reaches Fury, without allowing a poll in between.
  const arm = (target: Locator, event: 'keydown' | 'click') =>
    target.evaluate((node, type) => {
      node.addEventListener(
        type,
        () => {
          window.furyTestPad.down = [0];
        },
        {
          capture: true,
          once: true,
        },
      );
    }, event);
  const unchanged = async (target: Locator) => {
    expect(await page.evaluate(() => window.furyTestPad.down)).toEqual([0]);
    await sample(page, 0);
    await sample(page);
    await expect(target).toBeFocused();
    expect(await furyState(page)).toMatchObject({
      step: before.step,
      phase: 'pick',
      tally: { coins: 128 },
      rerolls: 0,
      offer: before.offer,
      perks: ['discount'],
    });
  };
  await sample(page);
  await arm(prizes, 'keydown');
  await page.keyboard.press('Escape');
  await unchanged(resume);
  await arm(resume, 'click');
  await resume.click();
  await unchanged(prizes);
  await press(page, 0);
  expect(await furyState(page)).toMatchObject({
    phase: 'travel',
    perks: ['discount', 'spikes'],
  });
});

test('Start over a bribe pauses the tray and consumes both chords before one fresh reroll and pick', async ({
  page,
}) => {
  await mountStandardPad(page);
  const { prizes, bribe, cards, coins } = await prizeBooth(page, fourTickets());
  const before = await furyState(page);
  await press(page, 14);
  await expect(bribe).toBeFocused();
  await sample(page, 9, 0, 4);
  const resume = page.getByRole('button', { name: 'Back to the violence' });
  await expect(resume).toBeFocused();
  await sample(page, 0, 4);
  await expect(resume).toBeFocused();
  await sample(page, 9, 0, 4, 5);
  await expect(prizes).toBeFocused();
  await sample(page, 0, 4, 5);
  await sample(page);
  expect(await furyState(page)).toMatchObject({
    step: before.step,
    phase: 'pick',
    tally: { coins },
    rerolls: 0,
    offer: before.offer,
    perks: before.perks,
  });
  await press(page, 14);
  await press(page, 0);
  await expect(bribe).toContainText('20');
  const paid = await furyState(page);
  expect(paid.tally.coins).toBe(coins - 10);
  expect(paid.rerolls).toBe(1);
  await press(page, 15);
  await expect(cards.first()).toBeFocused();
  await press(page, 0);
  expect((await furyState(page)).perks).toEqual([
    ...before.perks,
    paid.offer[0],
  ]);
});

async function readBothWays(page: Page, sheet: Locator) {
  const rows = sheet.getByRole('listitem');
  await expect(rows.first()).toBeInViewport();
  await expect(rows.last()).not.toBeInViewport();
  const top = () => sheet.evaluate((node) => node.scrollTop);
  await sample(page, 13);
  const first = await top();
  expect(first).toBeGreaterThan(0);
  await sample(page, 13);
  expect(await top()).toBe(first);
  await sample(page);
  const bottom = await sheet.evaluate(
    (node) => node.scrollHeight - node.clientHeight,
  );
  const turns = Math.ceil(bottom / first);
  expect(turns).toBeLessThan(48);
  for (let n = 0; n < turns; n++) await press(page, 13);
  await expect(rows.last()).toBeInViewport({ ratio: 1 });
  await expect(sheet.getByRole('button', { name: 'Back' })).toBeInViewport({
    ratio: 1,
  });
  for (let n = 0; n <= turns; n++) await press(page, 12);
  expect(await top()).toBe(0);
}

test('Up and Down page through a full Gear list and B returns to the paused opener without a kick', async ({
  page,
}) => {
  const run = createFury({
    seed: 11,
    perks: [...PERK_IDS, 'fridge', 'fridge'],
  }).checkpoint;
  run.stop = 24;
  await prepare(page.context(), {
    save: { run, tutorialDone: true },
    boot: { hold: true },
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await keepKickingWithPad(page);
  await seekTick(page, 205);
  await press(page, 9);
  const gear = page.getByRole('button', { name: /Gear ×/ });
  await openWithPad(page, gear);
  const sheet = page.getByRole('dialog', { name: 'Gear' });
  await readBothWays(page, sheet);
  await expect(sheet.getByRole('button', { name: 'Back' })).toBeFocused();
  await press(page, 1);
  await expect(gear).toBeFocused();
  await press(page, 9);
  await runPlaying(page);
  expect((await furyState(page)).step).toBe(205);
  expect(await page.evaluate(() => window.__kiln?.log().inputs)).toEqual([]);
});

test('the pad scrolls both Rap sheet lists, changes tabs horizontally and returns to the title with B', async ({
  page,
}) => {
  await title(page);
  await page.setViewportSize({ width: 568, height: 320 });
  const button = page.getByRole('button', { name: /Rap sheet/ });
  await openWithPad(page, button);
  const sheet = page.getByRole('dialog', { name: 'Rap sheet' });
  await readBothWays(page, sheet);
  await press(page, 14);
  const offences = sheet.getByRole('button', { name: /Offences/ });
  await expect(offences).toBeFocused();
  await press(page, 0);
  await expect(offences).toHaveAttribute('aria-pressed', 'true');
  await readBothWays(page, sheet);
  await expect(offences).toBeFocused();
  await press(page, 1);
  await expect(button).toBeFocused();
});

test('controller A accepts the displayed Free Play level on entry and B returns from each guide without editing or saving it', async ({
  page,
}) => {
  const before = await title(page);
  const open = page.getByRole('button', { name: 'Free Play' });
  await openWithPad(page, open);
  const gate = page.getByRole('dialog', { name: 'Free Play' });
  const guide = page.getByRole('dialog', { name: 'Controls' });
  await press(page, 0);
  await expect(guide).toBeVisible();
  await expect(guide.locator('[data-move]')).toHaveCount(3);
  await press(page, 1);
  await expect(gate.getByRole('spinbutton')).toHaveValue('1');
  await expect(
    gate.getByRole('button', { name: 'Play level 1', exact: true }),
  ).toBeFocused();
  await press(page, 1);
  await expect(open).toBeFocused();
  expect(await storedFury(page)).toBe(before);
});

test('the controller dials exact Free Play levels in steps of one, ten and fifty, then starts 200 without a stray input', async ({
  page,
}) => {
  const before = await title(page);
  await page.setViewportSize({ width: 320, height: 568 });
  await openWithPad(page, page.getByRole('button', { name: 'Free Play' }));
  const gate = page.getByRole('dialog', { name: 'Free Play' });
  const level = gate.getByRole('spinbutton');
  await press(page, 5);
  await expect(level).toHaveValue('51');
  await press(page, 4);
  await press(page, 14);
  await expect(level).toHaveValue('1');
  await press(page, 12);
  await press(page, 15);
  await expect(level).toHaveValue('12');
  await press(page, 13);
  await expect(level).toHaveValue('2');
  for (let i = 0; i < 4; i++) await press(page, 5);
  await expect(level).toHaveValue('200');
  await expect(gate.getByRole('slider')).toHaveValue('200');
  const play = gate.getByRole('button', { name: 'Play level 200' });
  await expect(play).toBeFocused();
  await expect(play).toBeInViewport({ ratio: 1 });
  await press(page, 0);
  const guide = page.getByRole('dialog', { name: 'Controls' });
  await expect(guide.locator('[data-move]')).toHaveCount(4);
  await press(page, 1);
  await expect(play).toBeFocused();
  await press(page, 0);
  await expect(guide).toBeVisible();
  await press(page, 0);
  await runPlaying(page);
  await seekTick(page, 1);
  expect((await furyState(page)).stop).toBe(199);
  expect(await page.evaluate(() => window.__kiln?.log().inputs)).toEqual([]);
  expect(await storedFury(page)).toBe(before);
});
