import { test, type Page } from '@playwright/test';
import { decodeSave } from '../../../../../packages/core/src/index';
import type { Checkpoint } from '../../../src/sim/types/types';
import { FURY_SAVE } from '../../../src/save/save';
import { RULES, STEP } from '../../../src/sim/tuning';
import {
  expect,
  furyState,
  continueToTray,
  runPlaying,
  seekTick,
  storedFury,
  startRun,
  type SeekTaps,
} from '../fury-fixtures';
import { mediaRequests, turnPhone, unversioned } from '../fury-probes';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

async function openYard(page: Page) {
  await continueToTray(page, 14);
  await page.locator('button.fury-perk').first().tap();
  await runPlaying(page);
  const travel = await furyState(page);
  expect(travel.phase).toBe('travel');
  return Math.round((travel.since + 1.8) / STEP);
}

async function persisted(page: Page) {
  const data = await storedFury(page);
  return decodeSave(FURY_SAVE, () => data).value;
}

function addYardTime(before: Checkpoint | null, ticks: number) {
  if (!before?.clock)
    throw new Error('Expected a measured split before demolition');
  expect(before.clock.levelTicks).toBe(0);
  const { pending, ...next } = before;
  expect(pending).toBe('demolition');
  return {
    ...next,
    clock: { ...before.clock, runTicks: before.clock.runTicks + ticks },
  };
}

async function turnOnPause(page: Page) {
  await page.getByRole('button', { name: 'Pause', exact: true }).tap();
  await turnPhone(page);
  await page.keyboard.press('ArrowUp');
  await page.getByRole('button', { name: 'Back to the violence' }).tap();
  await runPlaying(page);
}

async function panel(page: Page, start: number, index: number) {
  const before = start + index * 270;
  const key = index % 2 ? 'R' : 'L';
  await seekTick(page, before);
  // The ordinary POWER area and inner half of the right key both kick.
  if (index === 0) await page.touchscreen.tap(78, 786);
  else if (key === 'R') await page.touchscreen.tap(530, 350);
  else await page.keyboard.press('ArrowLeft');
  await seekTick(page, before + 1);
  expect((await furyState(page)).demolition?.damage).toBe(index * 36 + 2);
  const taps: SeekTaps = [];
  for (let i = 1; i < 18; i++) taps.push([before + i * 15 + 1, key]);
  await seekTick(page, before + 256, taps);
  expect((await furyState(page)).demolition?.damage).toBe((index + 1) * 36);
}

test('the first wreck plays offline across a pause and phone turn, saves one best and hands a live level sixteen back', async ({
  page,
  context,
}) => {
  const media = mediaRequests(page);
  const start = await openYard(page);
  const plates = [...media].filter((url) => url.includes('/scrap-'));
  expect(plates).toHaveLength(1);
  expect(plates[0]).toContain('/scrap-trabant.webp');
  expect(unversioned(plates)).toEqual([]);
  const after = mediaRequests(page);
  await context.setOffline(true);
  await seekTick(page, start);
  const first = await furyState(page);
  expect(first.demolition).toEqual({
    target: 'trabant',
    lap: 0,
    ticks: 0,
    damage: 0,
  });
  const checkpoint = (await persisted(page)).run;
  expect(checkpoint?.stop).toBe(15);
  await panel(page, start, 0);
  await seekTick(page, start + 268);
  await turnOnPause(page);
  expect((await furyState(page)).demolition).toMatchObject({
    damage: 36,
    ticks: 268,
    jumpedAt: 256,
  });
  for (let i = 1; i < 4; i++) await panel(page, start, i);
  const receipt = [{ target: 'trabant', lap: 0, rules: RULES, ticks: 1066 }];
  await expect
    .poll(async () => (await persisted(page)).demolition)
    .toEqual(receipt);
  await seekTick(page, start + 1281, [
    [start + 1080, 'R'],
    [start + 1081, 'S'],
  ]);
  const last = await furyState(page);
  expect(last.demolition).toMatchObject({ ticks: 1066, damage: 144 });
  expect(last.meter).toEqual(first.meter);
  expect(last.tally).toEqual(first.tally);
  await seekTick(page, start + 1282);
  const next = await furyState(page);
  expect([next.stop, next.phase, next.demolition]).toEqual([
    15,
    'intro',
    undefined,
  ]);
  expect((await persisted(page)).run).toEqual(addYardTime(checkpoint, 1066));
  expect((await persisted(page)).demolition).toEqual(receipt);
  expect([...after]).toEqual([]);
});

test('a turn before the 45-second bell leaves idle play scoreless through the level sixteen handoff', async ({
  page,
}) => {
  const start = await openYard(page);
  await seekTick(page, start + 5399);
  const won = await persisted(page);
  await turnOnPause(page);
  expect((await furyState(page)).demolition).toMatchObject({
    ticks: 5399,
    damage: 0,
  });
  await seekTick(page, start + 5400);
  expect((await furyState(page)).demolition).toMatchObject({
    ticks: 5400,
    damage: 0,
  });
  await page.touchscreen.tap(530, 350);
  await seekTick(page, start + 5615);
  const hold = await furyState(page);
  expect(hold.phase).toBe('demolition');
  expect(hold.demolition).toMatchObject({ ticks: 5400, damage: 0 });
  await seekTick(page, start + 5616);
  const next = await furyState(page);
  expect([next.stop, next.phase, next.demolition]).toEqual([
    15,
    'intro',
    undefined,
  ]);
  const saved = await persisted(page);
  expect(saved.demolition).toEqual(won.demolition);
  expect(saved.run).toEqual(addYardTime(won.run, 5400));
});

test('a cold bonus and a paused restart retain the prize, count prior effort and owe one prop until the bell', async ({
  page,
}) => {
  const start = await openYard(page);
  await seekTick(page, start + 60, [[start + 1, 'L']]);
  const won = (await persisted(page)).run;
  expect(won?.pending).toBe('demolition');
  expect((await furyState(page)).demolition?.damage).toBe(2);
  await page.reload();
  await startRun(page, 'Keep kicking');
  const cold = await furyState(page);
  expect(cold.phase).toBe('demolition');
  expect(cold.demolition).toEqual({
    target: 'trabant',
    ticks: 0,
    lap: 0,
    damage: 0,
  });
  expect(cold.checkpoint.perks).toEqual(won?.perks);
  expect(cold.checkpoint.clock?.runTicks).toBe(
    (won?.clock?.runTicks ?? 0) + 60,
  );
  await seekTick(page, 30, [[1, 'L']]);
  expect((await furyState(page)).demolition?.damage).toBe(2);
  await page.getByRole('button', { name: 'Pause', exact: true }).tap();
  await page.getByRole('button', { name: 'Start this level over' }).tap();
  await runPlaying(page);
  await seekTick(page, 1, [[1, 'L']]);
  expect((await furyState(page)).demolition?.damage).toBe(2);
  await seekTick(page, 5400);
  const paid = addYardTime(won, 60 + 30 + 5400);
  await expect.poll(async () => (await persisted(page)).run).toEqual(paid);
  await page.reload();
  await startRun(page, 'Keep kicking');
  const after = await furyState(page);
  expect(after.phase).toBe('intro');
  expect(after.checkpoint).toEqual(paid);
});
