import { expect, test } from '@playwright/test';
import { defaultFurySave } from '../../src/save/save';
import { specialCharge, specialReady } from '../../src/sim/combat/charge';
import { createFury } from '../../src/sim/sim';
import { recordFury, specialBot } from '../support/fury-bot';
import {
  continueSaved,
  furyState,
  prepare,
  seekTick,
  startRun,
  type SeekTaps,
} from './fury-fixtures';
import { applied } from './fury-probes';

const FRESH = {
  save: { tutorialDone: true, runs: 3 },
  boot: { hold: true, seed: 11 },
};

test('keyboard reversals outrun both recovering legs and ignore the repeat from a held key', async ({
  page,
  context,
}) => {
  await prepare(context, FRESH);
  await page.goto('/');
  await startRun(page);
  await page.keyboard.down('ArrowRight');
  await seekTick(page, 2);
  await page.keyboard.press('a');
  await page.keyboard.down('ArrowRight');
  await seekTick(page, 4);
  await page.keyboard.up('ArrowRight');
  expect((await furyState(page)).pony.aim).toBe(-1);
  await page.keyboard.press('s');
  await seekTick(page, 6);
  const turning = await furyState(page);
  expect(turning.pony.aim).toBe(1);
  expect(turning.pony.lastKick.side).toBe(-1);
  await page.keyboard.press('ArrowLeft');
  await seekTick(page, 17);
  const held = await furyState(page);
  expect(held.pony.lastKick.side).toBe(1);
  expect(held.pony.aim).toBe(-1);
  const taps = await applied(page);
  const second = taps[1];
  if (typeof second === 'object')
    expect(second).toEqual({ key: 'L', held: 'R' });
  expect(
    taps.map((a) =>
      typeof a === 'object' && a !== null && 'key' in a ? a.key : a,
    ),
  ).toEqual(['R', 'L', 'R', 'L']);
});

test('arrows, A W S E, legacy aliases and simultaneous mouse buttons log all four controls in order', async ({
  page,
  context,
}) => {
  await prepare(context, FRESH);
  await page.goto('/');
  await startRun(page);
  for (const key of [
    'ArrowLeft',
    'ArrowDown',
    'ArrowUp',
    'ArrowRight',
    'a',
    'e',
    'w',
    's',
    'f',
    'j',
    'd',
  ]) {
    await page.keyboard.press(key);
  }
  await seekTick(page, 2);
  expect(await applied(page)).toEqual([
    'L',
    'P',
    'sDown',
    'sUp',
    'R',
    'L',
    'P',
    'sDown',
    'sUp',
    'R',
    'L',
    'R',
    'R',
  ]);
  await page.mouse.move(760, 218);
  await page.mouse.down();
  await page.mouse.down({ button: 'right' });
  await page.mouse.down({ button: 'middle' });
  await page.mouse.up();
  await page.mouse.up({ button: 'right' });
  await page.mouse.up({ button: 'middle' });
  await page.mouse.move(80, 222);
  await page.mouse.wheel(0, 80);
  await page.mouse.click(80, 222, { button: 'right' });
  await seekTick(page, 4);
  expect((await applied(page)).slice(13)).toEqual([
    'L',
    { key: 'R', held: 'L' },
    'sDown',
    'sUp',
    'R',
  ]);
  expect(specialCharge(await furyState(page))).toBe(0);
});

/** The same player carries the Farm kicks into the second world and earns the rest there. */
function opening(seed: number) {
  const resume = recordFury({ seed }, specialBot, (s) => s.stop === 1).state
    .checkpoint;
  const run = recordFury(
    { seed, resume },
    specialBot,
    (s) => s.tally.lastSpecial !== undefined,
  );
  const taps: SeekTaps = [];
  for (const [tick, button] of run.inputs) {
    if (button === 'S') return { taps, tick, resume };
    if (button === 'L' || button === 'R') taps.push([tick, button]);
  }
  throw new Error('The second world did not earn its special.');
}

test('twenty landed kicks light the bank and a wheel click spends it once on a real incoming wave', async ({
  page,
  context,
}) => {
  const seed = 8;
  await page.setViewportSize({ width: 720, height: 420 });
  await prepare(context, { ...FRESH, boot: { ...FRESH.boot, seed } });
  const { taps, tick, resume } = opening(seed);
  await continueSaved(
    page,
    { ...defaultFurySave(), ...FRESH.save, run: resume },
    0,
  );
  expect((await furyState(page)).tally.hits).toBe(14);
  await seekTick(page, tick - 1, taps);
  const earned = await furyState(page);
  expect(earned.tally.hits).toBe(20);
  expect(specialReady(earned)).toBe(true);
  await page.mouse.click(122, 210, { button: 'middle' });
  await page.keyboard.press('w');
  await seekTick(page, tick + 42);
  const striking = await furyState(page);
  expect(striking.meter.special).toMatchObject({
    id: 'copter',
    atHit: 20,
    startTick: tick,
  });
  expect(striking.tally.lastSpecial).toEqual({ uses: 1, atHit: 20 });
  expect(striking.tally.kills).toBeGreaterThan(earned.tally.kills);
  expect(specialCharge(striking)).toBe(0);
  expect((await applied(page)).slice(-4)).toEqual([
    'sDown',
    'sUp',
    'sDown',
    'sUp',
  ]);
});

test('W, Up and repeated wheel clicks during one dry Meat Copter spin leave only its original guard', async ({
  page,
  context,
}) => {
  await prepare(context, FRESH);
  const run = createFury({ seed: 11 }).checkpoint;
  run.tries = 1;
  run.tally.hits = 60;
  run.tally.drawnSpecial = 'copter';
  run.tally.lastSpecial = { uses: 2, atHit: 40 };
  const save = { ...defaultFurySave(), ...FRESH.save, run };
  await continueSaved(page, save, 146);
  await page.keyboard.press('w');
  await seekTick(page, 148);
  expect((await furyState(page)).meter.special).toMatchObject({
    id: 'copter',
    atHit: 60,
    startTick: 147,
  });
  for (const tick of [170, 300, 304, 332, 360]) {
    await seekTick(page, tick);
    await page.keyboard.press('ArrowUp');
    await page.mouse.click(80, 222, { button: 'middle' });
  }
  await seekTick(page, 364);
  const guarded = await furyState(page);
  expect('special' in guarded.meter).toBe(false);
  expect(guarded.meter.guard).toEqual({ atHit: 60, untilTick: 423 });
  expect(guarded.tally.lastSpecial).toEqual({ uses: 2, atHit: 40 });
  expect(specialCharge(guarded)).toBe(0);
  expect(await applied(page)).toEqual(Array(11).fill(['sDown', 'sUp']).flat());
});

test('one held Enter opens Pause and a fresh press resumes from the same tick', async ({
  page,
  context,
}) => {
  await prepare(context, FRESH);
  await page.goto('/');
  await startRun(page);
  await seekTick(page, 250);
  const pause = page.getByRole('button', { name: 'Pause' });
  const resume = page.getByRole('button', { name: 'Back to the violence' });
  await pause.focus();
  await page.keyboard.down('Enter');
  await expect(resume).toBeFocused();
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(resume).toBeFocused();
  expect((await furyState(page)).step).toBe(250);
  await page.keyboard.press('Enter');
  await expect(pause).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await seekTick(page, 252);
  expect(await applied(page)).toEqual(['cancel', 'L']);
});
