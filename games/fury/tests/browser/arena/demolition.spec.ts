import { test, type Page } from '@playwright/test';
import { decodeSave } from '../../../../../packages/core/src/index';
import type { Checkpoint } from '../../../src/sim/types/types';
import { FURY_SAVE } from '../../../src/save/save';
import {
  DEMOLITION_DISPLAY,
  DEMOLITION_GO,
  DEMOLITION_LIMIT,
} from '../../../src/sim/demolition';
import { PHASE_TIME, RULES, STEP } from '../../../src/sim/tuning';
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

const BEFORE_GO = DEMOLITION_GO - 1;
const MASH = 'Mash HOOF and YEET as fast as possible!';

function announcement(page: Page, text: string) {
  return expect(
    page.getByRole('region', { name: 'Arena' }),
  ).toHaveAccessibleDescription(text);
}

async function openYard(page: Page) {
  await continueToTray(page, 14);
  await page.locator('button.fury-perk').first().tap();
  await runPlaying(page);
  const travel = await furyState(page);
  expect(travel.phase).toBe('travel');
  return Math.round((travel.since + PHASE_TIME.travel) / STEP);
}

async function countdown(page: Page, entry: number) {
  let line = MASH;
  for (const [at, count] of [
    [66, 3],
    [186, 2],
    [306, 1],
  ] as const) {
    await seekTick(page, entry + at - 1);
    await announcement(page, line);
    await seekTick(page, entry + at);
    line = MASH + ' ' + count;
    await announcement(page, line);
    await expect(page.locator('#fury-pads [aria-live="polite"]')).toHaveText(
      String(count),
    );
  }
  await seekTick(page, entry + BEFORE_GO);
  await announcement(page, line);
  expect((await furyState(page)).demolition).toMatchObject({
    ticks: 0,
    damage: 0,
  });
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
  expect((await furyState(page)).demolition).toMatchObject({
    ticks: index * 270 + 1,
    damage: index * 36 + 2,
  });
  if (index === 0) await announcement(page, MASH + ' GO!');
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
  const entry = await openYard(page);
  const start = entry + BEFORE_GO;
  const plates = [...media].filter((url) => url.includes('/scrap-'));
  expect(plates).toHaveLength(1);
  expect(plates[0]).toContain('/scrap-trabant.webp');
  expect(unversioned(plates)).toEqual([]);
  const after = mediaRequests(page);
  await context.setOffline(true);
  await seekTick(page, entry);
  const first = await furyState(page);
  expect(first.levelStep).toBe(entry);
  expect(first.demolition).toEqual({
    target: 'trabant',
    lap: 0,
    ticks: 0,
    damage: 0,
  });
  await announcement(page, MASH);
  const checkpoint = (await persisted(page)).run;
  expect(checkpoint?.stop).toBe(15);
  await countdown(page, entry);
  await panel(page, start, 0);
  await seekTick(page, start + 268);
  await turnOnPause(page);
  expect((await furyState(page)).demolition).toMatchObject({
    damage: 36,
    ticks: 268,
    jumpedAt: 256,
  });
  for (let i = 1; i < 4; i++) await panel(page, start, i);
  const result = 'You wrecked it! 8.883 seconds.';
  await announcement(page, result);
  const receipt = [{ target: 'trabant', lap: 0, rules: RULES, ticks: 1066 }];
  await expect
    .poll(async () => (await persisted(page)).demolition)
    .toEqual(receipt);
  const handoff = start + 1066 + DEMOLITION_DISPLAY;
  await seekTick(page, handoff - 1, [
    [start + 1080, 'R'],
    [start + 1081, 'S'],
    [handoff - 1, 'L'],
  ]);
  await announcement(page, result);
  const last = await furyState(page);
  expect(last.demolition).toMatchObject({ ticks: 1066, damage: 144 });
  expect(last.meter).toEqual(first.meter);
  expect(last.tally).toEqual(first.tally);
  await seekTick(page, handoff);
  const next = await furyState(page);
  expect([next.stop, next.phase, next.demolition]).toEqual([
    15,
    'intro',
    undefined,
  ]);
  expect((await persisted(page)).run).toEqual(addYardTime(checkpoint, 1066));
  expect((await persisted(page)).demolition).toEqual(receipt);
  await expect(page.locator('#fury-pads')).toContainText(
    'When AUTO fills, kick toward an enemy to fire.',
  );
  expect([...after]).toEqual([]);
});

test('a kick held across GO and a turn before the 45-second bell leave the yard scoreless through the handoff', async ({
  page,
}) => {
  const start = (await openYard(page)) + BEFORE_GO;
  await seekTick(page, start - 1);
  await page.keyboard.down('ArrowLeft');
  await seekTick(page, start);
  expect(await page.evaluate(() => window.__kiln?.log().inputs.at(-1))).toEqual(
    [start, 'L'],
  );
  expect((await furyState(page)).demolition).toMatchObject({
    ticks: 0,
    damage: 0,
  });
  await seekTick(page, start + 1);
  await page.keyboard.down('ArrowLeft');
  await seekTick(page, start + 60);
  await announcement(page, MASH + ' GO!');
  await page.keyboard.up('ArrowLeft');
  expect((await furyState(page)).demolition).toMatchObject({
    ticks: 60,
    damage: 0,
  });
  await seekTick(page, start + 61);
  await announcement(page, MASH);
  const bell = start + DEMOLITION_LIMIT;
  await seekTick(page, bell - 1);
  const won = await persisted(page);
  await turnOnPause(page);
  expect((await furyState(page)).demolition).toMatchObject({
    ticks: 5399,
    damage: 0,
  });
  await seekTick(page, bell);
  await announcement(page, 'Time up! 45.000 seconds.');
  expect((await furyState(page)).demolition).toMatchObject({
    ticks: 5400,
    damage: 0,
  });
  await page.touchscreen.tap(530, 350);
  const handoff = bell + DEMOLITION_DISPLAY;
  await seekTick(page, handoff - 1);
  await announcement(page, 'Time up! 45.000 seconds.');
  const hold = await furyState(page);
  expect(hold.phase).toBe('demolition');
  expect(hold.demolition).toMatchObject({ ticks: 5400, damage: 0 });
  await seekTick(page, handoff);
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
  const start = (await openYard(page)) + BEFORE_GO;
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
  await seekTick(page, BEFORE_GO, [
    [1, 'L'],
    [BEFORE_GO, 'R'],
  ]);
  await announcement(page, MASH + ' 1');
  expect((await furyState(page)).demolition).toEqual(cold.demolition);
  await seekTick(page, BEFORE_GO + 30, [[DEMOLITION_GO, 'L']]);
  expect((await furyState(page)).demolition?.damage).toBe(2);
  await page.getByRole('button', { name: 'Pause', exact: true }).tap();
  await page.getByRole('button', { name: 'Start this level over' }).tap();
  await runPlaying(page);
  await seekTick(page, 1, [[1, 'L']]);
  await announcement(page, MASH);
  expect((await furyState(page)).demolition).toEqual(cold.demolition);
  await seekTick(page, DEMOLITION_GO, [[DEMOLITION_GO, 'L']]);
  expect((await furyState(page)).demolition).toMatchObject({
    ticks: 1,
    damage: 2,
  });
  await seekTick(page, BEFORE_GO + DEMOLITION_LIMIT);
  const paid = addYardTime(won, 60 + 30 + 5400);
  await expect.poll(async () => (await persisted(page)).run).toEqual(paid);
  await page.reload();
  await startRun(page, 'Keep kicking');
  const after = await furyState(page);
  expect(after.phase).toBe('intro');
  expect(after.checkpoint).toEqual(paid);
});
