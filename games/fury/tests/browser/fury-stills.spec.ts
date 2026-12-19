import { test } from '@playwright/test';
import { createFury } from '../../src/sim/sim';
import { perfectBot, recordFury, standStill } from '../support/fury-bot';
import {
  expect,
  furyState,
  picturesLoaded,
  prepare,
  seekTick,
  runPlaying,
  startRun,
  type SeekTaps,
} from './fury-fixtures';

/**
 * Pixels of the current game, pinned in Docker (scripts/vrt.sh). Runs are
 * held at tick 0 and sought in fixed frames, so each still is a function of
 * seed 11 and the perfect bot's inputs. A deliberate change of pixels
 * re-records them with an approved reason; nothing here writes baselines.
 */

const SEED = 11;

/** A returning player who has the tutorial behind them and some history. */
const VETERAN = {
  tutorialDone: true,
  runs: 4,
  best: 18_250,
  bestCombo: 61,
  bestWorlds: 2,
  kills: 940,
};

/** The perfect bot's run on seed 11 to tick 4800: its taps, its first pick, its end. */
function botRun() {
  const run = recordFury({ seed: SEED }, perfectBot, (s) => s.step >= 4800);
  const taps: SeekTaps = [];
  let pick: { tick: number; index: number } | null = null;
  for (const [tick, input] of run.inputs) {
    if (input === 'L' || input === 'R') taps.push([tick, input]);
    else if (typeof input === 'object' && 'pick' in input)
      pick ??= { tick, index: input.pick };
  }
  if (!pick) throw new Error('the bot took no perk before tick 4800');
  return { taps, pick, state: run.state };
}

test('the title screen of a returning player looks the way it was recorded, wordmark, pony, stats and buttons', async ({
  page,
  context,
}) => {
  await prepare(context, { save: VETERAN, boot: { hold: true } });
  await page.goto('/');
  await expect(
    page.getByRole('button', { name: 'Start kicking' }),
  ).toBeVisible();
  await picturesLoaded(page);
  await expect(page).toHaveScreenshot('fury-title.png');
});

test('seed 11 played by the perfect bot looks the way it was recorded at ticks 600, 2400 and 4800 and at the first pick', async ({
  page,
  context,
}) => {
  const run = botRun();
  await prepare(context, { save: VETERAN, boot: { seed: SEED, hold: true } });
  await page.goto('/');
  await startRun(page);
  const step = async () => (await furyState(page)).step;
  await seekTick(page, 600, run.taps);
  await expect(page).toHaveScreenshot('fury-seed11-tick600.png');
  await seekTick(page, 2400, run.taps);
  await expect(page).toHaveScreenshot('fury-seed11-tick2400.png');
  await seekTick(page, 4800, run.taps);
  expect(await step()).toBe(run.pick.tick - 1);
  const perks = page.getByRole('region', { name: 'Choose a perk' });
  await expect(perks).toBeVisible();
  await picturesLoaded(page);
  await expect(page).toHaveScreenshot('fury-seed11-pick.png');
  await perks.locator('button.fury-perk').nth(run.pick.index).click();
  await expect(perks).toBeHidden();
  await runPlaying(page);
  await seekTick(page, 4800, run.taps);
  const s = await furyState(page);
  const live = {
    step: s.step,
    stop: s.stop,
    score: s.tally.score,
    perks: s.perks,
  };
  const { stop, tally, perks: held } = run.state;
  expect(live).toEqual({ step: 4800, stop, score: tally.score, perks: held });
  await expect(page).toHaveScreenshot('fury-seed11-tick4800.png');
});

test('seed 11 left standing dies on the first level and its results card looks the way it was recorded', async ({
  page,
  context,
}) => {
  const dead = createFury({ seed: SEED });
  standStill(dead);
  await prepare(context, { save: VETERAN, boot: { seed: SEED, hold: true } });
  await page.goto('/');
  await startRun(page);
  await seekTick(page, dead.step + 120);
  expect((await furyState(page)).step).toBe(dead.step);
  const results = page.getByRole('region', { name: 'Results' });
  await expect(results).toBeVisible();
  await picturesLoaded(page);
  await expect(page).toHaveScreenshot('fury-seed11-results.png');
});
