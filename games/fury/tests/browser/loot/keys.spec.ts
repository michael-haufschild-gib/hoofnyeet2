import { expect, test } from '@playwright/test';
import { FACTORY_KEYS, KEYBOARD_SAVE } from '../../../src/save/keyboard';
import { fourTickets, lastBribe, prizeBooth } from './booth';
import { perfectBot, recordFury } from '../../support/fury-bot';
import {
  continueToTray,
  furyState,
  prepare,
  seekTick,
  startRun,
  tapsIn,
  storedFury,
} from '../fury-fixtures';

test('a runner can read every card, reroll once and take the second fresh perk without a pointer', async ({
  page,
}) => {
  const { cards, bribe, coins } = await prizeBooth(page, fourTickets());
  await expect(cards.locator('kbd')).toHaveText(['1', '2', '3', '4']);
  await expect(cards.locator('kbd').first()).toBeVisible();
  for (const card of await cards.all()) {
    await page.keyboard.press('ArrowRight');
    await expect(card).toBeFocused();
    await expect(card).toHaveCSS('outline-style', 'solid');
  }
  await page.keyboard.press('ArrowDown');
  await expect(bribe).toBeFocused();
  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(bribe).toContainText('20');
  await expect(bribe).toBeFocused();
  const now = await furyState(page);
  expect(now.tally.coins).toBe(coins - 10);
  await page.keyboard.press('ArrowUp');
  await expect(cards.last()).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(cards.nth(1)).toBeFocused();
  await page.keyboard.press('Enter');
  expect((await furyState(page)).perks).toEqual(['discount', now.offer[1]]);
});

test('an earned lesson opens from the tray by arrow, rehearses by keyboard and returns to the same pick', async ({
  page,
}) => {
  await continueToTray(page, 18);
  const before = await furyState(page);
  const stored = await storedFury(page);
  await page.keyboard.press('ArrowRight');
  const ticket = page.locator('.fury-perks .fury-unlock');
  await expect(ticket).toBeFocused();
  await page.keyboard.press('Enter');
  const detail = page.getByRole('dialog', { name: 'Contempt of Hoof' });
  await expect(detail.getByRole('button', { name: 'Back' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(detail.getByRole('button', { name: 'Practice' })).toBeFocused();
  await page.keyboard.press('Enter');
  const studio = page.locator('dialog.fury-studio');
  await expect(studio.getByRole('heading')).toBeFocused();
  await page.keyboard.press('KeyS');
  await expect(studio.locator('[data-result="wrong"]')).toContainText(
    'You pressed POWER.',
  );
  await page.keyboard.press('Escape');
  await expect(detail.getByRole('button', { name: 'Practice' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(ticket).toBeFocused();
  expect(await storedFury(page)).toEqual(stored);
  expect((await furyState(page)).offer).toEqual(before.offer);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.fury-perk').first()).toBeFocused();
  await page.keyboard.press('Space');
  expect((await furyState(page)).perks.at(-1)).toBe(before.offer[0]);
});

test('direct fourth pick skips a rebound number, a modified key and an auto-repeat without spending gold', async ({
  page,
}) => {
  const data = {
    ...FACTORY_KEYS,
    L: [{ code: 'Digit2', label: '2' }, ...FACTORY_KEYS.L.slice(1)],
  };
  await page.addInitScript(({ key, body }) => localStorage.setItem(key, body), {
    key: KEYBOARD_SAVE.key,
    body: JSON.stringify({ version: KEYBOARD_SAVE.version, data }),
  });
  const { cards, coins } = await prizeBooth(page, fourTickets());
  await expect(cards.nth(1).locator('kbd')).toHaveCount(0);
  await page.keyboard.press('Digit2');
  await page.keyboard.press('Shift+Digit3');
  await page.keyboard.press('Digit5');
  await page
    .locator('.fury-perks')
    .dispatchEvent('keydown', { key: '4', code: 'Digit4', repeat: true });
  await expect(cards).toHaveCount(4);
  const before = await furyState(page);
  expect(before.tally.coins).toBe(coins);
  await page.keyboard.press('Digit4');
  expect((await furyState(page)).perks).toEqual(['discount', before.offer[3]]);
});

test('a fresh Enter on the tray takes the first perk without requiring a steering press', async ({
  page,
}) => {
  const seed = 11;
  const run = recordFury({ seed }, perfectBot, (s) => s.phase === 'pick');
  await prepare(page.context(), {
    save: { tutorialDone: true },
    boot: { hold: true, seed },
  });
  await page.goto('/');
  await startRun(page);
  await seekTick(page, run.end, tapsIn(run));
  await expect(page.locator('.fury-perks')).toBeFocused();
  await page.keyboard.press('Enter');
  expect((await furyState(page)).perks.at(-1)).toBe(run.state.offer[0]);
});

test('paying for the last fresh card gives control back to the tray and skips the disabled bribe', async ({
  page,
}) => {
  const { cards, bribe } = await prizeBooth(page, lastBribe());
  await page.keyboard.press('ArrowLeft');
  await expect(bribe).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(bribe).toBeDisabled();
  await expect(page.locator('.fury-perks')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(cards.last()).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(cards.first()).toBeFocused();
  // The automation keyboard has Num Lock off. End must never buy a card.
  const first = cards.first();
  await first.dispatchEvent('keydown', {
    code: 'Numpad1',
    key: 'End',
    location: 3,
  });
  await expect(first).toBeFocused();
  await first.dispatchEvent('keydown', {
    code: 'Numpad1',
    key: '1',
    location: 3,
  });
  expect((await furyState(page)).perks.at(-1)).toBe('wig');
});
