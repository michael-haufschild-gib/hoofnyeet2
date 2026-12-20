import { expect, type Page, test } from '@playwright/test';
import { mountStandardPad, sampleFramePad } from '../arena/controller';
import { furyState } from '../fury-fixtures';
import { fourTickets, prizeBooth } from './booth';

async function takeThird(
  page: Page,
  before: Awaited<ReturnType<typeof furyState>>,
) {
  const state = await furyState(page);
  expect(state.offer).toEqual(before.offer);
  expect(state.tally.coins).toBe(before.tally.coins);
  await page.keyboard.press('Digit3');
  expect((await furyState(page)).perks).toEqual([
    ...before.perks,
    before.offer[2],
  ]);
}

for (const held of ['mouse', 'Space']) {
  test(`a ${held} held through a controller bribe cannot buy the new price on release`, async ({
    page,
  }) => {
    await mountStandardPad(page);
    const { bribe, coins } = await prizeBooth(page, fourTickets());
    await page.keyboard.press('ArrowLeft');
    await expect(bribe).toBeFocused();
    await sampleFramePad(page);
    if (held === 'mouse') {
      await bribe.hover();
      await page.mouse.down();
      // WebKit leaves the pressed button unfocused. Aim the pad at the same offer.
      await bribe.focus();
    } else await page.keyboard.down('Space');
    await sampleFramePad(page, 0);
    await expect(bribe).toContainText('20');
    await sampleFramePad(page);
    if (held === 'mouse') await page.mouse.up();
    else await page.keyboard.up('Space');
    expect((await furyState(page)).tally.coins).toBe(coins - 10);
    await expect(bribe).toBeFocused();
    await page.keyboard.press('Enter');
    expect((await furyState(page)).tally.coins).toBe(coins - 30);
  });
}

test('a hidden tray forgets Space and a held pad until the next fresh pick', async ({
  page,
}) => {
  await mountStandardPad(page);
  const { prizes, bribe } = await prizeBooth(page, fourTickets());
  const before = await furyState(page);
  await page.keyboard.press('ArrowLeft');
  await expect(bribe).toBeFocused();
  await page.keyboard.down('Space');
  await page.evaluate(() => {
    window.dispatchEvent(
      new PageTransitionEvent('pagehide', { persisted: true }),
    );
    window.furyTestPad.down = [0];
    window.dispatchEvent(
      new PageTransitionEvent('pageshow', { persisted: true }),
    );
  });
  const resume = page.getByRole('button', { name: 'Back to the violence' });
  await expect(resume).toBeFocused();
  await sampleFramePad(page, 0);
  await page.keyboard.up('Space');
  await sampleFramePad(page);
  await expect(resume).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(prizes).toBeFocused();
  await takeThird(page, before);
});

test('a shortcut assigned to HOOF in Pause stays out of the restored tray', async ({
  page,
}) => {
  const { cards, prizes } = await prizeBooth(page, fourTickets());
  const before = await furyState(page);
  await page.keyboard.press('Escape');
  const activate = (name: string) =>
    page.getByRole('button', { name, exact: true }).press('Enter');
  await activate('Controls');
  await activate('Keyboard & mouse');
  await activate('HOOF key A');
  await page.keyboard.press('Digit2');
  await activate('Save controls');
  await activate('Back');
  await activate('Back to the violence');
  await expect(prizes).toBeFocused();
  await expect(cards.nth(1).locator('kbd')).toHaveCount(0);
  await page.keyboard.press('Digit2');
  await expect(prizes).toBeFocused();
  await takeThird(page, before);
});
