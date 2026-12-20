import { expect, type Page } from '@playwright/test';
import { createFury } from '../../../src/sim/sim';
import {
  GADGETS,
  PERK_IDS,
  type PerkId,
} from '../../../src/sim/types/perk-ids';
import type { Checkpoint } from '../../../src/sim/types/types';
import { perfectBot, recordFury } from '../../support/fury-bot';
import { prepare, seekTick, startRun, tapsIn } from '../fury-fixtures';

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
  await prepare(page.context(), {
    save: { run, tutorialDone: true },
    boot: { hold: true },
  });
  await page.goto('/');
  await startRun(page, 'Keep kicking');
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
