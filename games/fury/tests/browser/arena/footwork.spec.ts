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
import { applied, layoutOf, turnPhone } from '../fury-probes';

const seed = 11;
test.use({ hasTouch: true });

async function bank(page: Page, stop = 27) {
  const run = createFury({ seed }).checkpoint;
  run.tries = 1;
  run.stop = stop;
  run.tally.hits = 15;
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

async function heldCopter(
  page: Page,
  s: Awaited<ReturnType<typeof furyState>>,
) {
  expect(specialCharge(s)).toBe(15);
  expect(s.tally.drawnSpecial).toBe('copter');
  expect(await applied(page)).toEqual(['L', 'L', 'P', 'sDown', 'sUp']);
}

test('a four-tap title rehearsal in level twenty still lands on the first sampled frame with gold saved', async ({
  page,
  context,
}) => {
  await prepare(context, {
    save: { tutorialDone: true },
    boot: { hold: true, seed },
  });
  const half = await bank(page, 19);
  expect(Math.round(half)).toBe(20);
  for (const [tick, key] of [
    [154, 'a'],
    [174, 'a'],
    [198, 'e'],
    [218, 'w'],
  ] as const) {
    await seekTick(page, tick);
    await page.keyboard.press(key);
  }
  await seekTick(page, 221);
  const s = await furyState(page);
  expect(s.meter.special?.footwork?.code).toBe('LLRR.LL');
  await heldCopter(page, s);
});

test('level 25 takes a three-in-two HOOF phrase under two thumbs off the downbeat and keeps the gold copter', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await prepare(context, {
    save: { tutorialDone: true },
    boot: { hold: true, seed },
  });
  const half = await bank(page, 24);
  expect(60 / (2 * STEP * half)).toBeCloseTo(174.24);
  const layout = await layoutOf(page);
  if (!layout) throw new Error('Missing thumb layout');
  for (const [index, key] of (['L', 'L', 'P', 'S'] as const).entries()) {
    const pad = layout.pads[key];
    await seekTick(page, 154 + 4 * Math.round((index * half) / 3));
    await page.touchscreen.tap(pad.x + pad.w / 2, pad.y + pad.h / 2);
  }
  await seekTick(page, 241);
  const s = await furyState(page);
  expect(s.meter.special).toMatchObject({
    startTick: 239,
    footwork: { code: 'LLRR.LL', side: -1 },
  });
  await heldCopter(page, s);
});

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
    expect(live.tally.hits).toBe(15);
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
    expect(specialCharge(ended)).toBe(15);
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
  ]).toEqual(['free', 'idle', 15]);
  expect(specialReady(held)).toBe(true);
  await page.keyboard.press('w');
  await seekTick(page, 168);
  expect((await furyState(page)).meter.special).toMatchObject({
    startTick: 166,
    id: 'copter',
  });
  expect(await applied(page)).toEqual(['sDown', 'cancel', 'sDown', 'sUp']);
});

test('seeking a saved pair and a solo SPECIAL through the page recovers the exact Boot instead of losing a thumb', async ({
  context,
  page,
}) => {
  await prepare(context, {
    save: { tutorialDone: true },
    boot: { hold: true, seed },
  });
  const half = await bank(page);
  const at = (slot: number) => 150 + Math.round(slot * half);
  await seekTick(page, at(7) + 1, [
    [at(0), 'L'],
    [at(1), 'L'],
    [at(2), 'P'],
    [at(3), 'R'],
    [at(4), 'P'],
    [at(5), 'R'],
    [at(6), 'P'],
    [at(6) + 2, { key: 'S', held: 'P' }],
    [at(6) + 5, 'sUp'],
    [at(7), 'S'],
  ]);
  expect((await applied(page)).slice(-5)).toEqual([
    'P',
    { key: 'S', held: 'P' },
    'sUp',
    'sDown',
    'sUp',
  ]);
  const s = await furyState(page);
  expect(s.meter.special?.footwork).toEqual({ code: 'LLRR.LLR', side: -1 });
  expect(specialCharge(s)).toBe(15);
  expect([s.tally.lastSpecial?.uses ?? 0, s.tally.drawnSpecial]).toEqual([
    0,
    'copter',
  ]);
});

async function overlap(page: Page, touch: boolean, reverse: boolean) {
  const layout = await layoutOf(page);
  if (!layout) throw new Error('Missing layout before thumb pair');
  const { pads } = layout;
  const pair = [pads.S, pads.P].map(({ x, y, w, h }, index) => ({
    x: Math.floor(x + w / 2),
    y: Math.floor(y + h / 2),
    id: index + 1,
  }));
  if (reverse) pair.reverse();
  const first = pair[0];
  if (!first) throw new Error('No first thumb');
  if (touch) {
    const client = await page.context().newCDPSession(page);
    try {
      for (const points of [[first], pair])
        await client.send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: points,
        });
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      });
    } finally {
      await client.detach();
    }
    return;
  }
  await page.mouse.move(pads.P.x + pads.P.w / 2, pads.P.y + pads.P.h / 2);
  const buttons = ['middle', 'left'] as const;
  const order = reverse ? [buttons[1], buttons[0]] : buttons;
  for (const button of order) await page.mouse.down({ button });
  for (const button of order) await page.mouse.up({ button });
}

test('two overlapping pads keep the full bank in portrait and the reverse order stays safe after rotating', async ({
  page,
  context,
  browserName,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await prepare(context, {
    save: { tutorialDone: true },
    boot: { hold: true, seed },
  });
  await bank(page);
  await overlap(page, browserName === 'chromium', false);
  await seekTick(page, 159);
  expect(await applied(page)).toEqual([
    'sDown',
    { key: 'P', held: 'S' },
    'sUp',
  ]);
  await turnPhone(page);
  await overlap(page, browserName === 'chromium', true);
  await seekTick(page, 171);
  expect((await applied(page)).slice(-3)).toEqual([
    'P',
    { key: 'S', held: 'P' },
    'sUp',
  ]);
  const s = await furyState(page);
  expect([
    s.meter.special?.id,
    s.tally.lastSpecial?.uses ?? 0,
    s.tally.drawnSpecial,
  ]).toEqual([undefined, 0, 'copter']);
  expect(specialCharge(s)).toBe(15);
});
