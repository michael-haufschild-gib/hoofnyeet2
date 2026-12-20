import { expect, test } from '@playwright/test';
import { decodeSave } from '../../../../../packages/core/src/index';
import { FURY_SAVE } from '../../../src/save/save';
import { createFury } from '../../../src/sim/sim';
import { furyClock } from '../../../src/sim/clock';
import { callFury, furyState, storedFury } from '../fury-fixtures';
import { prizeBooth } from './booth';

function dinner() {
  const run = createFury({ seed: 15, perks: ['discount'] }).checkpoint;
  run.stop = 38;
  run.tally.coins = 57;
  run.clock = { partial: true, runTicks: 5400315, levelTicks: 473992 };
  return run;
}

test('a reduced-motion coffee break fits the lesson and all four prizes without delaying a purchase', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 480 });
  const { prizes, cards, bribe, coins } = await prizeBooth(page, dinner());
  const film = prizes.locator('.fury-buffet');
  const ticket = prizes.locator('.fury-unlock');
  await expect(film).toHaveAccessibleName('Coffee break');
  await expect(film).toHaveAccessibleDescription(/steals the sheep’s doughnut/);
  const sheets = film.locator('image');
  await expect(sheets).toHaveCount(2);
  for (const sheet of await sheets.all()) {
    await expect(sheet).toHaveAttribute('href', /^data:image\/webp;base64,/);
  }
  await expect(film.locator('text')).toHaveText('ETERNAL RECURRENCE.');
  await expect(cards).toHaveCount(4);
  await expect(ticket).toContainText('Holy Guacamolar');
  await expect(prizes.locator('.fury-news')).toContainText('Coffin Wheel');
  const face = prizes.locator(
    '.fury-rank, .fury-buffet, .fury-splits dd, #fury-pick, button, #fury-wallet',
  );
  for (const size of [
    { width: 320, height: 480 },
    { width: 460, height: 320 },
    { width: 650, height: 521 },
  ]) {
    await page.setViewportSize(size);
    for (const piece of await face.all()) {
      await expect(piece).toBeInViewport({ ratio: 1 });
    }
  }
  const start = await furyState(page);
  await ticket.click();
  await expect(
    page.getByRole('dialog').getByRole('button', { name: 'Back' }),
  ).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(ticket).toBeFocused();
  await bribe.click();
  await expect(bribe).toContainText('20');
  const paid = await furyState(page);
  expect(paid.tally.coins).toBe(coins - 10);
  await expect(film.locator('text')).toHaveText('ETERNAL RECURRENCE.');
  await page.keyboard.press('Digit1');
  await expect(cards).toHaveCount(0);
  const raw = await storedFury(page);
  const next = decodeSave(FURY_SAVE, () => raw).value.run;
  expect(next?.stop).toBe(39);
  expect(next?.perks.at(-1)).toBe(paid.offer[0]);
  expect(next?.clock?.runTicks).toBe(furyClock(start).runTicks);
});

test('watching the entire coffee break, pausing and resuming keeps the punchline, deal and race time', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const { prizes } = await prizeBooth(page, dinner());
  const line = prizes.locator('.fury-buffet text');
  await expect(line).toHaveText('NIETZSCHE AGAIN?');
  const opened = await furyState(page);
  await callFury(page, 'release');
  await expect(line).toHaveText('FUCK. HE WAS RIGHT.', { timeout: 18000 });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Back to the violence' }).click();
  await expect(line).toHaveText('FUCK. HE WAS RIGHT.');
  const returned = await furyState(page);
  expect(returned.offer).toEqual(opened.offer);
  expect(furyClock(returned)).toEqual(furyClock(opened));
});
