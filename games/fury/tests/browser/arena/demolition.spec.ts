import { test, type Page } from '@playwright/test';
import { decodeSave } from '../../../../../packages/core/src/index';
import { FURY_SAVE } from '../../../src/save/save';
import { RULES, STEP } from '../../../src/sim/tuning';
import {
  expect,
  furyState,
  continueToTray,
  runPlaying,
  seekTick,
  storedFury,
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
  // The ordinary POWER position and the inner half of the right key must both be kicking here.
  await page.touchscreen.tap(78, 786);
  await seekTick(page, start + 1);
  expect((await furyState(page)).demolition?.damage).toBe(2);
  await page.getByRole('button', { name: 'Pause', exact: true }).tap();
  await turnPhone(page);
  await page.keyboard.press('ArrowUp');
  await page.getByRole('button', { name: 'Back to the violence' }).tap();
  await runPlaying(page);
  expect((await furyState(page)).demolition?.ticks).toBe(1);
  for (let i = 1; i < 16; i++) {
    const before = start + 15 * i;
    await seekTick(page, before);
    if (Math.floor(i / 4) % 2 === 0) await page.keyboard.press('ArrowLeft');
    else await page.touchscreen.tap(530, 350);
    await seekTick(page, before + 1);
    expect((await furyState(page)).demolition?.damage).toBe(2 * (i + 1));
  }
  const receipt = [{ target: 'trabant', lap: 0, rules: RULES, ticks: 226 }];
  await expect
    .poll(async () => (await persisted(page)).demolition)
    .toEqual(receipt);
  await seekTick(page, start + 441, [
    [start + 240, 'R'],
    [start + 241, 'S'],
  ]);
  const last = await furyState(page);
  expect(last.demolition).toMatchObject({ ticks: 226, damage: 32 });
  expect(last.meter).toEqual(first.meter);
  expect(last.tally).toEqual(first.tally);
  await seekTick(page, start + 442);
  const next = await furyState(page);
  expect([next.stop, next.phase, next.demolition]).toEqual([
    15,
    'intro',
    undefined,
  ]);
  expect((await persisted(page)).run).toEqual(checkpoint);
  expect((await persisted(page)).demolition).toEqual(receipt);
  expect([...after]).toEqual([]);
});
