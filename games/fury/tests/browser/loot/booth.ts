import { expect, type Page } from '@playwright/test';
import { decodeSave } from '../../../../../packages/core/src/index';
import { STEP } from '../../../src/sim/tuning';
import { furyClock } from '../../../src/sim/clock';
import { defaultFurySave, FURY_SAVE } from '../../../src/save/save';
import { createFury } from '../../../src/sim/sim';
import {
  GADGETS,
  PERK_IDS,
  type PerkId,
} from '../../../src/sim/types/perk-ids';
import type { Checkpoint } from '../../../src/sim/types/types';
import { perfectBot, recordFury } from '../../support/fury-bot';
import {
  callFury,
  furyState,
  storedFury,
  continueSaved,
  prepare,
  seekTick,
  tapsIn,
} from '../fury-fixtures';

/** Four cards and enough coins to pay for another draw. */
export function fourTickets() {
  const seed = 11;
  const run = createFury({ seed, perks: ['discount'] }).checkpoint;
  run.stop = 1;
  run.tally.coins = 57;
  return run;
}

/** The next bribe must exhaust the pool while keeping the other three prizes. */
export function lastBribe() {
  const left: PerkId[] = ['honk', 'wig', 'beater', 'aftershock', 'vows'];
  const perks = PERK_IDS.filter((id) => !left.includes(id));
  const run = createFury({
    seed: 11,
    perks: [...perks, ...GADGETS, ...GADGETS],
  }).checkpoint;
  run.stop = 55;
  return run;
}

/** Reach the real loot screen with its opening focus on the tray. */
export async function prizeBooth(page: Page, run: Checkpoint) {
  const recording = recordFury(
    { seed: run.seed, resume: run },
    perfectBot,
    (s) => s.phase === 'pick',
    5000,
  );
  await prepare(page.context(), { boot: { hold: true } });
  await continueSaved(
    page,
    { ...defaultFurySave(), run, tutorialDone: true },
    1,
  );
  await seekTick(page, recording.end, tapsIn(recording));
  const prizes = page.getByRole('region', { name: 'Choose a perk' });
  await expect(prizes).toBeFocused();
  return {
    prizes,
    cards: prizes.locator('button.fury-perk'),
    bribe: prizes.locator('button.fury-reroll'),
    coins: recording.state.tally.coins,
  };
}

/** Remaining Rampage on the saved road after reading, buying another draw and taking its first offer. */
export async function shopWithRampage(
  page: Page,
  method: 'touch' | 'keyboard',
) {
  const seed = 11;
  const run = recordFury({ seed }, perfectBot, (s) => s.stop === 6).state
    .checkpoint;
  const { bribe, cards, coins } = await prizeBooth(page, run);
  const opened = await furyState(page);
  const remaining = Math.round(opened.meter.until / STEP) - opened.step;
  expect(remaining).toBe(499);
  await callFury(page, 'release');
  await expect
    .poll(async () => (await furyState(page)).step)
    .toBeGreaterThan(opened.step + 60);
  if (method === 'touch') {
    await page.setViewportSize({ width: 320, height: 568 });
    await bribe.tap();
  } else {
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Enter');
  }
  await expect(bribe).toContainText('20');
  const bought = await furyState(page);
  expect(bought.tally.coins).toBe(coins - 10);
  expect(bought.rerolls).toBe(1);
  expect(Math.round(bought.meter.until / STEP) - bought.step).toBe(remaining);
  expect(furyClock(bought)).toEqual(furyClock(opened));
  if (method === 'touch') {
    await page.setViewportSize({ width: 568, height: 320 });
    await cards.first().tap();
  } else {
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
  }
  await expect(cards).toHaveCount(0);
  const raw = await storedFury(page);
  const next = decodeSave(FURY_SAVE, () => raw).value.run;
  expect(next?.stop).toBe(7);
  expect(next?.clock?.runTicks).toBe(furyClock(opened).runTicks);
  expect(next?.perks.at(-1)).toBe(bought.offer[0]);
  return next?.rampage?.ticks;
}
