import { test, expect, type Page } from '@playwright/test';
import { defaultFurySave } from '../../../src/save/save';
import { specialCharge, specialReady } from '../../../src/sim/combat/charge';
import { createFury } from '../../../src/sim/sim';
import { STEP } from '../../../src/sim/tuning';
import {
  continueSaved,
  furyState,
  prepare,
  runPlaying,
  seekTick,
} from '../fury-fixtures';
import { applied } from '../fury-probes';

const seed = 11;

async function bank(page: Page) {
  const run = createFury({ seed }).checkpoint;
  run.tries = 1;
  run.tally.hits = 20;
  run.tally.drawnSpecial = 'copter';
  await continueSaved(
    page,
    { ...defaultFurySave(), tutorialDone: true, runs: 3, run },
    146,
  );
  const s = await furyState(page);
  expect(specialReady(s)).toBe(true);
  return s.grid.beat / (2 * STEP);
}

for (const first of ['KeyW', 'KeyE']) {
  test(`the Boot of Justice lands from ${first} first without spending the charged Meat Copter`, async ({
    page,
    context,
  }) => {
    await prepare(context, {
      save: { tutorialDone: true },
      boot: { hold: true, seed },
    });
    const half = await bank(page);
    for (const [slot, key] of [
      'a',
      'a',
      'e',
      's',
      'e',
      's',
      'pair',
      'w',
    ].entries()) {
      await seekTick(page, 150 + Math.round(slot * half));
      if (key !== 'pair') await page.keyboard.press(key);
      else
        await page.evaluate((down) => {
          const other = down === 'KeyE' ? 'KeyW' : 'KeyE';
          for (const type of ['keydown', 'keyup']) {
            for (const code of [down, other])
              window.dispatchEvent(
                new KeyboardEvent(type, {
                  code,
                  key: code.slice(-1).toLowerCase(),
                  cancelable: true,
                }),
              );
          }
        }, first);
    }
    const start = 151 + Math.round(7 * half);
    await seekTick(page, start + 1);
    const live = await furyState(page);
    expect(live.meter.special).toMatchObject({
      startTick: start,
      footwork: { code: 'LLRR.LLR', side: -1 },
    });
    expect(live.tally.hits).toBe(20);
    expect([
      live.tally.drawnSpecial,
      live.tally.lastSpecial?.uses ?? 0,
    ]).toEqual(['copter', 0]);
    const chord =
      first === 'KeyE'
        ? ['P', { key: 'S', held: 'P' }]
        : ['sDown', { key: 'P', held: 'S' }];
    expect(await applied(page)).toEqual([
      'L',
      'L',
      'P',
      'R',
      'P',
      'R',
      ...chord,
      'sUp',
      'sDown',
      'sUp',
    ]);
    await seekTick(page, start + 185);
    const ended = await furyState(page);
    expect([
      ended.meter.special?.id ?? 'quiet',
      ended.meter.guard?.footwork?.code,
    ]).toEqual(['quiet', 'LLRR.LLR']);
    expect(specialCharge(ended)).toBe(20);
    expect([
      ended.tally.drawnSpecial,
      ended.tally.lastSpecial?.uses ?? 0,
    ]).toEqual(['copter', 0]);
  });
}

test('a held SPECIAL released on Pause is cancelled on resume and a new tap still spends the bank', async ({
  page,
  context,
}) => {
  await prepare(context, {
    save: { tutorialDone: true },
    boot: { hold: true, seed },
  });
  await bank(page);
  await page.keyboard.down('w');
  await seekTick(page, 148);
  expect((await furyState(page)).meter.solo?.kind).toBe('gold');
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await page.keyboard.up('w');
  await page.getByRole('button', { name: 'Back to the violence' }).click();
  await runPlaying(page);
  await seekTick(page, 165);
  const held = await furyState(page);
  expect([
    held.meter.solo?.kind ?? 'free',
    held.meter.special?.id ?? 'idle',
    specialCharge(held),
  ]).toEqual(['free', 'idle', 20]);
  expect(specialReady(held)).toBe(true);
  await page.keyboard.press('w');
  await seekTick(page, 168);
  expect((await furyState(page)).meter.special).toMatchObject({
    startTick: 166,
    id: 'copter',
  });
  expect(await applied(page)).toEqual(['sDown', 'cancel', 'sDown', 'sUp']);
});
