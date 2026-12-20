import { test, expect, type Page } from '@playwright/test';
import { defaultFurySave } from '../../../src/save/save';
import { specialCharge, specialReady } from '../../../src/sim/combat/charge';
import { createFury } from '../../../src/sim/sim';
import {
  continueSaved,
  furyState,
  prepare,
  runPlaying,
  seekTick,
} from '../fury-fixtures';
import { applied, layoutOf, stampHeldInputs, turnPhone } from '../fury-probes';

const seed = 11;
test.use({ hasTouch: true });

async function bank(page: Page, stop = 27) {
  await prepare(page.context(), {
    save: { tutorialDone: true },
    boot: { hold: true, seed },
  });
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
  await stampHeldInputs(page);
}

async function heldCopter(
  page: Page,
  s: Awaited<ReturnType<typeof furyState>>,
) {
  expect(specialCharge(s)).toBe(15);
  expect(s.tally.drawnSpecial).toBe('copter');
  expect(await applied(page)).toEqual(['L', 'L', 'P', 'sDown', 'sUp']);
}

test('a level 20 phrase accepts a full 350 ms between presses and keeps the saved gold', async ({
  page,
}) => {
  await bank(page, 19);
  for (const [tick, key] of [
    [154, 'a'],
    [174, 'a'],
    [216, 's'],
    [236, 'w'],
  ] as const) {
    await seekTick(page, tick);
    await page.keyboard.press(key);
  }
  await seekTick(page, 241);
  const s = await furyState(page);
  expect(s.meter.special?.footwork?.code).toBe('LLRR.LL');
  await heldCopter(page, s);
});

test('level 25 accepts uneven two-thumb gaps and keeps the gold copter', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await bank(page, 24);
  const layout = await layoutOf(page);
  if (!layout) throw new Error('Missing thumb layout');
  for (const [tick, key] of [
    [154, 'L'],
    [170, 'L'],
    [194, 'P'],
    [206, 'S'],
  ] as const) {
    const pad = layout.pads[key];
    await seekTick(page, tick);
    await page.touchscreen.tap(pad.x + pad.w / 2, pad.y + pad.h / 2);
  }
  await seekTick(page, 211);
  const s = await furyState(page);
  expect(s.meter.special).toMatchObject({
    startTick: 211,
    footwork: { code: 'LLRR.LL', side: -1 },
  });
  await heldCopter(page, s);
});

for (const first of ['KeyW', 'KeyS']) {
  test(`the Boot of Justice lands from ${first} first without spending the charged Meat Copter`, async ({
    page,
  }) => {
    await bank(page);
    for (const [tick, key] of [
      [150, 'a'],
      [161, 'a'],
      [180, 's'],
      [194, 'd'],
      [211, 's'],
      [224, 'd'],
      [246, 'pair'],
      [263, 'w'],
    ] as const) {
      await seekTick(page, tick);
      if (key !== 'pair') await page.keyboard.press(key);
      else {
        const other = first === 'KeyS' ? 'KeyW' : 'KeyS';
        await page.keyboard.down(first);
        await page.keyboard.down(other);
        await page.keyboard.up(first);
        await page.keyboard.up(other);
      }
    }
    const start = 268;
    await seekTick(page, start + 1);
    const live = await furyState(page);
    const chord =
      first === 'KeyS'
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
    expect(live.meter.special).toMatchObject({
      startTick: start,
      footwork: { code: 'LLRR.LLR', side: -1 },
    });
    expect(live.tally.hits).toBe(15);
    expect([
      live.tally.drawnSpecial,
      live.tally.lastSpecial?.uses ?? 0,
    ]).toEqual(['copter', 0]);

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
}) => {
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
  await seekTick(page, 170);
  expect((await furyState(page)).meter.special).toMatchObject({
    startTick: 170,
    id: 'copter',
  });
  expect(await applied(page)).toEqual(['sDown', 'cancel', 'sDown', 'sUp']);
});

test('seeking a saved pair and a solo SPECIAL through the page recovers the exact Boot instead of losing a thumb', async ({
  page,
}) => {
  await bank(page);
  const at = (slot: number) => 150 + 17 * slot;
  await seekTick(page, at(7) + 4, [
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
  browserName,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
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

for (const control of ['keyboard', 'thumbs'] as const) {
  test(`a ${control} chain starts on each finish, turns under the first prop and keeps both moves across Pause`, async ({
    page,
  }) => {
    if (control === 'thumbs')
      await page.setViewportSize({ width: 320, height: 568 });
    await bank(page);
    const layout = await layoutOf(page);
    if (!layout) throw new Error('No pads');
    const keys = { L: 'a', R: 'd', S: 'w', P: 's' };
    const tap = async (tick: number, key: keyof typeof keys) => {
      await seekTick(page, tick);
      const pad = layout.pads[key];
      if (control === 'keyboard') await page.keyboard.press(keys[key]);
      else await page.touchscreen.tap(pad.x + pad.w / 2, pad.y + pad.h / 2);
    };
    for (const [tick, key] of [
      [153, 'L'],
      [174, 'L'],
      [203, 'P'],
      [218, 'S'],
      [232, 'R'],
      [253, 'R'],
      [267, 'P'],
      [296, 'S'],
    ] as const)
      await tap(tick, key);
    await seekTick(page, 301);
    const both = await furyState(page);
    expect(both.meter.backing).toMatchObject([
      { startTick: 223, footwork: { code: 'LLRR.LL' } },
    ]);
    expect(both.meter.special).toMatchObject({
      startTick: 301,
      footwork: { code: 'LLRR.RR' },
    });
    expect(both.pony.aim).toBe(1);
    await tap(309, 'L');
    await seekTick(page, 310);
    expect((await furyState(page)).pony.aim).toBe(-1);

    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    const held = await furyState(page);
    expect([
      held.step,
      held.meter.special?.startTick,
      held.meter.backing?.[0]?.startTick,
    ]).toEqual([310, 301, 223]);
    await page.getByRole('button', { name: 'Back to the violence' }).click();
    await runPlaying(page);
    await seekTick(page, 390);
    expect((await furyState(page)).meter.backing?.[0]?.startTick).toBe(223);
    await seekTick(page, 391);
    const solo = await furyState(page);
    expect([solo.meter.backing, solo.meter.special?.startTick]).toEqual([
      undefined,
      301,
    ]);
    await seekTick(page, 473);
    const tail = await furyState(page);
    expect([tail.meter.special, tail.meter.guard?.footwork?.code]).toEqual([
      undefined,
      'LLRR.RR',
    ]);
    expect([specialCharge(tail), tail.tally.lastSpecial]).toEqual([
      15,
      undefined,
    ]);
    expect(tail.tally.hurts).toBe(0);
  });
}
