import { expect, test } from '@playwright/test';
import { decodeSave } from '../../../../../packages/core/src/index';
import { FURY_SAVE } from '../../../src/save/save';
import { furyState, runPlaying, seekTick, storedFury } from '../fury-fixtures';
import { applied } from '../fury-probes';
import { fourTickets, prizeBooth, shopWithRampage } from './booth';

test('a failed trip banks the paid choice once through held Enter, hidden Retry and Resume', async ({
  page,
}) => {
  let online = false;
  let hits = 0;
  let release: () => void = () => {
    throw new Error('Missing retry');
  };
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    (url) => url.pathname === '/audio/boss-act2.mp3',
    async (route) => {
      hits++;
      if (!online) return route.fulfill({ status: 404 });
      await pending;
      await route.continue();
    },
  );
  const { coins, bribe } = await prizeBooth(page, {
    ...fourTickets(),
    stop: 3,
  });
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect(bribe).toContainText('20');
  await page.keyboard.press('ArrowRight');
  const offer = (await furyState(page)).offer;
  await page.keyboard.down('Enter');
  const retry = page.getByRole('button', { name: 'Try again' });
  await expect(retry).toBeFocused();
  const raw = await storedFury(page);
  const paid = decodeSave(FURY_SAVE, () => raw).value.run;
  expect(paid).toMatchObject({
    stop: 4,
    tally: { coins: coins - 10 },
    perks: ['discount', offer[0]],
  });
  const failed = hits;
  expect(failed).toBeGreaterThan(0);
  online = true;
  try {
    await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await expect(retry).toBeFocused();
    expect(hits).toBe(failed);
    await page.keyboard.press('Enter');
    await expect.poll(() => hits).toBe(failed + 1);
    await page.keyboard.down('KeyA');
    await page.evaluate(() => {
      window.dispatchEvent(
        new PageTransitionEvent('pagehide', { persisted: true }),
      );
      window.dispatchEvent(
        new PageTransitionEvent('pageshow', { persisted: true }),
      );
    });
    expect(await storedFury(page)).toBe(raw);
  } finally {
    release();
  }
  const resume = page.getByRole('button', { name: 'Back to the violence' });
  await expect(resume).toBeFocused();
  await page.keyboard.press('Enter');
  await runPlaying(page);
  await page.keyboard.up('KeyA');
  const state = await furyState(page);
  const log = await applied(page);
  await seekTick(page, state.step + 280);
  const arrived = await furyState(page);
  expect(arrived.stop).toBe(4);
  expect(arrived.perks).toEqual(paid?.perks);
  expect(arrived.tally.coins).toBe(coins - 10);
  expect((await applied(page)).slice(log.length)).toEqual(['cancel']);
});

test('reading the tray and buying a keyboard reroll keep every earned Rampage tick until travel', async ({
  page,
}) => {
  expect(await shopWithRampage(page, 'keyboard')).toBe(499 - 216);
});
