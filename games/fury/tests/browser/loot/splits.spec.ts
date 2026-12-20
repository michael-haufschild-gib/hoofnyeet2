import { expect, test, type Page } from '@playwright/test';
import { returnFromHistory } from '../fury-probes';
import { decodeSave } from '../../../../../packages/core/src/index';
import { defaultFurySave, FURY_SAVE } from '../../../src/save/save';
import { furyClock } from '../../../src/sim/clock';
import { createFury } from '../../../src/sim/sim';
import type { Checkpoint } from '../../../src/sim/types/types';
import { KNOCKOUT_TIME, PHASE_TIME, STEP } from '../../../src/sim/tuning';
import { finishTime } from '../../../src/ui/fury-stats';
import { perfectBot, recordFury } from '../../support/fury-bot';
import {
  continueSaved,
  FIFTH_LEVEL,
  furyState,
  prepare,
  runPlaying,
  seekTick,
  startRun,
  storedFury,
  tapsIn,
  thumbViewports,
  type SeekTaps,
} from '../fury-fixtures';

const seed = 11;
const firstJudgement = Math.ceil(KNOCKOUT_TIME / STEP);

async function readings(page: Page, level: number, run: number) {
  const pair = page.locator('dl.fury-splits');
  await expect(pair).toHaveCount(1);
  await expect(pair.locator('dt')).toHaveText(['Level', 'Run']);
  await expect(pair.locator('dd')).toHaveText([
    finishTime(level),
    finishTime(run),
  ]);
}

async function loseOpener(page: Page) {
  await prepare(page.context(), {
    boot: { hold: true, seed },
    save: { tutorialDone: true },
  });
  await page.goto('/');
  await startRun(page);
  return retry(page);
}

async function retry(page: Page) {
  await seekTick(page, 5000);
  const dead = await furyState(page);
  expect(dead.phase).toBe('dead');
  await page.getByRole('button', { name: /^Again/ }).click();
  await runPlaying(page);
  return dead;
}

test('two deaths and two countdowns count on the first perk screen while picking and pause add no time', async ({
  page,
}) => {
  const first = await loseOpener(page);
  const second = await retry(page);
  const paid = first.step + second.step;
  const attempt = recordFury(
    { seed, resume: second.checkpoint, retry: 'death' },
    perfectBot,
    (s) => s.phase === 'clear',
  );
  const at = attempt.end;
  await seekTick(page, 198);
  expect((await furyState(page)).goTick).toBe(504);
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await page.getByRole('button', { name: 'Back to the violence' }).click();
  await runPlaying(page);
  await seekTick(page, at, tapsIn(attempt));
  expect((await furyState(page)).phase).toBe('clear');
  await expect(page.locator('.fury-splits')).toHaveCount(0);
  await seekTick(page, at + firstJudgement + 1);
  const finish = at + paid;
  await readings(page, finish, finish);
  const { tally, checkpoint } = await furyState(page);
  const bags = page.locator('.fury-body-count strong');
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(bags).toHaveText(
    tally.kills - checkpoint.tally.kills + ' body bags',
  );
  await expect(bags).toBeInViewport({ ratio: 1 });
  const sign = await bags.boundingBox();
  const times = await page.locator('.fury-splits').boundingBox();
  if (!sign || !times) throw new Error('Missing race board');
  expect(sign.y).toBeGreaterThanOrEqual(397);
  expect(sign.y + sign.height).toBeLessThanOrEqual(times.y);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(bags).toBeHidden();
  await seekTick(page, at + 5400);
  await expect(page.locator('.fury-perks')).toBeFocused();
  await readings(page, finish, finish);
  await page.keyboard.press('Enter');
  await runPlaying(page);
  await readings(page, finish, finish);
  const text = await storedFury(page);
  expect(decodeSave(FURY_SAVE, () => text).value.run?.clock).toEqual({
    levelTicks: 0,
    runTicks: finish,
    partial: false,
  });
  await seekTick(page, (await furyState(page)).step + 260);
  await expect(page.locator('.fury-splits')).toHaveCount(0);
});

test('a prior hour of play and two lost attempts reach the four-choice ticket in either phone orientation', async ({
  page,
  context,
}) => {
  const run = createFury({ seed, perks: ['discount'] }).checkpoint;
  run.stop = 18;
  run.tries = 2;
  run.tally.deaths = 2;
  run.tally.coins = 135;
  run.clock = { runTicks: 473992, levelTicks: 6443, partial: false };
  const plan = recordFury(
    { seed, resume: run },
    perfectBot,
    (s) => s.phase === 'clear',
  );
  await prepare(context, { boot: { hold: true, seed } });
  await continueSaved(
    page,
    { ...defaultFurySave(), run, tutorialDone: true },
    24,
  );
  await seekTick(page, plan.end + firstJudgement + 4, tapsIn(plan));
  const level = plan.end + 6443;
  const total = plan.end + 473992;
  await readings(page, level, total);
  const ticket = page.locator('.fury-unlock');
  const times = page.locator('.fury-splits dd');
  const stops = [
    ...thumbViewports,
    { width: 320, height: 480 },
    { width: 480, height: 320 },
    { width: 540, height: 720 },
    { width: 861, height: 605 },
    { width: 900, height: 820 },
    { width: 1024, height: 768 },
  ];
  for (const size of stops) {
    await page.setViewportSize(size);
    await expect(ticket).toBeInViewport({ ratio: 1 });
    const tab = await ticket.boundingBox();
    if (!tab) throw new Error('Missing POWER ticket');
    for (const line of await times.all()) {
      await expect(line).toBeInViewport({ ratio: 1 });
      const box = await line.boundingBox();
      if (!box) throw new Error('Missing clock');
      const overlap =
        Math.min(box.x + box.width, tab.x + tab.width) - Math.max(box.x, tab.x);
      if (overlap > 0) expect(box.y).toBeGreaterThanOrEqual(tab.y + tab.height);
    }
  }
  await seekTick(page, plan.end + 800);
  await readings(page, level, total);
  const perks = page.locator('.fury-perk');
  await expect(perks).toHaveCount(4);
  for (const size of stops) {
    await page.setViewportSize(size);
    for (const control of await page
      .locator('.fury-perks button, .fury-splits dd, #fury-wallet')
      .all())
      await expect(control).toBeInViewport({ ratio: 1 });
  }
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect(page.locator('.fury-reroll')).toContainText('20');
  await readings(page, level, total);
});

async function openFreeTicket(page: Page, run: Checkpoint) {
  await prepare(page.context(), {
    save: { tutorialDone: true, run },
    boot: { hold: true, seed },
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Free Play', exact: true }).click();
  const stored = await storedFury(page);
  expect(decodeSave(FURY_SAVE, () => stored).value.run?.stop).toBe(run.stop);
  return stored;
}

test('Free Play counts a live restart and carries the first prize through hiding without banking either', async ({
  page,
}) => {
  const run = createFury({ seed }).checkpoint;
  run.stop = 6;
  const stored = await openFreeTicket(page, run);
  await startRun(page, 'Play level 1');
  await seekTick(page, 241);
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await page.getByRole('button', { name: 'Start this level over' }).click();
  await runPlaying(page);
  expect(await storedFury(page)).toBe(stored);
  const plan = recordFury({ seed }, perfectBot, (s) => s.phase === 'clear');
  await seekTick(page, plan.end + 690, tapsIn(plan));
  await readings(page, plan.end + 241, plan.end + 241);
  await expect(page.locator('.fury-perks')).toBeFocused();
  const prize = (await furyState(page)).offer[0];
  await page.keyboard.press('Enter');
  await runPlaying(page);
  await seekTick(page, (await furyState(page)).step + 280);
  expect(await furyState(page)).toMatchObject({ stop: 1, perks: [prize] });
  expect(await storedFury(page)).toBe(stored);
  await returnFromHistory(page);
  await expect(
    page.getByRole('button', { name: 'Back to the violence' }),
  ).toBeFocused();
  expect((await furyState(page)).checkpoint.perks).toEqual([prize]);
  expect(await storedFury(page)).toBe(stored);
  await page.getByRole('button', { name: 'Flee to the title' }).click();
  await expect(
    page.getByRole('button', { name: /Keep kicking.*level 7/ }),
  ).toBeVisible();
  expect(await storedFury(page)).toBe(stored);
});

test('Free Play from level fifteen bills the run for the wreck alone and opens sixteen without saving the prize or record', async ({
  page,
}) => {
  const stored = await openFreeTicket(page, FIFTH_LEVEL);
  const ticket = page.getByRole('dialog', { name: 'Free Play' });
  await ticket.getByRole('spinbutton', { name: 'Level' }).fill('15');
  await startRun(page, 'Play level 15');
  const opening = await furyState(page);
  expect(opening).toMatchObject({ seed, stop: 14, step: 0 });
  const plan = recordFury(
    { seed, resume: opening.checkpoint },
    perfectBot,
    (s) => s.phase === 'clear',
  );
  await seekTick(page, plan.end + 690, tapsIn(plan));
  await readings(page, plan.end, plan.end);
  const prize = (await furyState(page)).offer[0];
  await page.locator('button.fury-perk').first().click();
  await runPlaying(page);
  const travel = await furyState(page);
  expect(travel.phase).toBe('travel');
  const entry = Math.round((travel.since + PHASE_TIME.travel) / STEP);
  const go = entry + 426;
  await seekTick(page, go - 1);
  const ready = await furyState(page);
  expect(ready).toMatchObject({
    stop: 15,
    phase: 'demolition',
    demolition: { target: 'trabant', ticks: 0, damage: 0 },
  });
  expect(ready.perks).toContain(prize);
  expect(furyClock(ready)).toEqual({
    levelTicks: 0,
    runTicks: plan.end,
    partial: false,
  });
  expect(await storedFury(page)).toBe(stored);
  const taps: SeekTaps = [];
  for (let i = 0; i < 72; i++)
    taps.push([go + i * 15, Math.floor(i / 18) % 2 === 0 ? 'L' : 'R']);
  const finish = go + 1065;
  await seekTick(page, finish, taps);
  const result = await furyState(page);
  expect(result.demolition).toMatchObject({ ticks: 1066, damage: 144 });
  const paid = { levelTicks: 0, runTicks: plan.end + 1066, partial: false };
  expect(furyClock(result)).toEqual(paid);
  expect(await storedFury(page)).toBe(stored);
  const handoff = finish + 540;
  await seekTick(page, handoff - 1);
  expect((await furyState(page)).phase).toBe('demolition');
  await seekTick(page, handoff);
  const next = await furyState(page);
  expect(next).toMatchObject({ stop: 15, phase: 'intro', levelStep: handoff });
  expect(next.checkpoint.clock).toEqual(paid);
  await seekTick(page, handoff + 66);
  const playing = await furyState(page);
  expect(playing.phase).toBe('wave');
  expect(furyClock(playing)).toEqual({
    levelTicks: 66,
    runTicks: paid.runTicks + 66,
    partial: false,
  });
  expect(await storedFury(page)).toBe(stored);
});

test('reload during Again and a live restart keep every paid tick on a finished level', async ({
  page,
}) => {
  const first = await loseOpener(page);
  await seekTick(page, 240);
  await page.reload();
  await startRun(page, 'Keep kicking');
  const leg = first.step + 240;
  const resumed = await furyState(page);
  expect(resumed.goTick).toBe(264);
  expect(resumed.checkpoint.pending).toBe(264);
  expect(resumed.checkpoint.clock).toEqual({
    runTicks: leg,
    levelTicks: leg,
    partial: false,
  });
  await seekTick(page, 292);
  const pause = page.getByRole('button', { name: 'Pause', exact: true });
  await pause.click();
  await page.getByRole('button', { name: 'Start this level over' }).click();
  await runPlaying(page);
  await seekTick(page, 211);
  await pause.click();
  await page.getByRole('button', { name: 'Flee to the title' }).click();
  await startRun(page, 'Keep kicking');
  const prior = leg + 292 + 211;
  const { checkpoint } = await furyState(page);
  expect(checkpoint).not.toHaveProperty('pending');
  expect(checkpoint.clock).toEqual({
    runTicks: prior,
    levelTicks: prior,
    partial: false,
  });
  const clear = recordFury(
    { seed, resume: checkpoint },
    perfectBot,
    (s) => s.phase === 'clear',
  );
  await seekTick(page, clear.end + 692, tapsIn(clear));
  await readings(page, prior + clear.end, prior + clear.end);
});
