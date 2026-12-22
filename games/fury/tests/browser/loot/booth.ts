import { expect, type Page } from '@playwright/test';
import type { RenderHost } from '../../../../../packages/render/src/index';
import { decodeSave } from '../../../../../packages/core/src/index';
import { STEP } from '../../../src/sim/tuning';
import { layoutOf } from '../fury-probes';
import { mountStandardPad, sampleFramePad } from '../arena/controller';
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
  continueFifth,
  continueSaved,
  openSavedTitle,
  startRun,
  prepare,
  seekTick,
  tapsIn,
} from '../fury-fixtures';

/** Cash in one SPECIAL on the fifth stop, then hold the full animated results. */
export async function fifthFuneral(page: Page) {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await continueFifth(page);
  await seekTick(page, 12_000, [[200, 'S']]);
  return page.getByRole('region', { name: 'Results' });
}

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

/** Start the last POWER unlock in the absence of a perk tray and hold the knockout recording. */
export async function soldOutLesson(page: Page) {
  const seed = 11;
  const run = {
    ...createFury({ seed }).checkpoint,
    stop: 195,
    perks: [...PERK_IDS, ...GADGETS, ...GADGETS],
  };
  const plan = recordFury(
    { seed, resume: run },
    perfectBot,
    (s) => s.phase === 'travel',
    9000,
  );
  expect(plan.state.phase).toBe('travel');
  await prepare(page.context(), { boot: { hold: true, seed } });
  await openSavedTitle(page, { ...defaultFurySave(), tutorialDone: true, run });
  await startRun(page, 'Keep kicking');
  return plan;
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

/** Count stage draws alone. Pixi may still paint independent targets while hidden. */
function watchArena(page: Page) {
  return page.evaluateHandle(() => {
    const devices = Object(Reflect.get(Object(window.__kiln?.run), 'd'));
    const host: RenderHost = Reflect.get(devices, 'render');
    let draws = 0;
    const counter = {
      prerender({ container }: { container: unknown }) {
        if (container === host.stage) draws++;
      },
    };
    const before = host.renderer.runners.prerender;
    before.add(counter);
    return { count: () => draws, stop: () => before.remove(counter) };
  });
}

type OpeningControl = 'keyboard' | 'mouse' | 'touch' | 'pad';

/** Send a real left kick through the selected platform input after the reveal. */
export async function freshOpeningKick(page: Page, method: OpeningControl) {
  if (method === 'keyboard') return page.keyboard.press('KeyA');
  if (method === 'pad') {
    await sampleFramePad(page, 4);
    await sampleFramePad(page);
    return;
  }
  const layout = await layoutOf(page);
  if (!layout) throw new Error('Missing hoof pad');
  const { x, y, w, h } = layout.pads.L;
  if (method === 'touch') return page.touchscreen.tap(x + w / 2, y + h / 2);
  await page.mouse.click(x + w / 2, y + h / 2);
}

async function afterReveal(page: Page, method: OpeningControl, ticks: number) {
  await expect
    .poll(async () => {
      const s = await furyState(page);
      return s.stop === 10 && s.phase === 'wave'
        ? Math.round(s.meter.until / STEP) - s.step
        : null;
    })
    .toBe(ticks);
  await freshOpeningKick(page, method);
  await expect
    .poll(async () => {
      const s = await furyState(page);
      return s.pony.aimedAt >= s.since && s.pony.aim === -1
        ? Math.round((s.meter.until - s.pony.aimedAt) / STEP)
        : null;
    })
    .toBe(ticks);
}

/** Remaining Rampage on the saved road after reading, buying another draw and taking its first offer. */
export async function shopWithRampage(page: Page, method: OpeningControl) {
  // This tenth fight earns a Rampage late enough to survive the entire road.
  const seed = 43;
  const run = recordFury({ seed }, perfectBot, (s) => s.stop === 9).state
    .checkpoint;
  if (method === 'pad') await mountStandardPad(page);
  const { bribe, cards, coins } = await prizeBooth(page, run);
  const opened = await furyState(page);
  const remaining = Math.round(opened.meter.until / STEP) - opened.step;
  expect([opened.stop, remaining]).toEqual([9, 474]);
  const stage = await watchArena(page);
  await callFury(page, 'release');
  await expect
    .poll(async () => (await furyState(page)).step)
    .toBeGreaterThan(opened.step + 60);
  const draws = () => stage.evaluate((listener) => listener.count());
  expect(await draws()).toBe(0);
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
  await expect.poll(draws).toBeGreaterThan(0);
  await stage.evaluate((listener) => {
    listener.stop();
  });
  await stage.dispose();
  const raw = await storedFury(page);
  const next = decodeSave(FURY_SAVE, () => raw).value.run;
  expect(next?.stop).toBe(10);
  expect(next?.clock?.runTicks).toBe(furyClock(opened).runTicks);
  expect(next?.perks.at(-1)).toBe(bought.offer[0]);
  const ticks = next?.rampage?.ticks;
  if (!ticks) throw new Error('No Rampage on the road');
  await afterReveal(page, method, ticks);
  return ticks;
}
