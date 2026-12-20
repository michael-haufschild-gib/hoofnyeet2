import { expect, test, type Page } from '@playwright/test';
import { defaultFurySave } from '../../../src/save/save';
import { specialReady } from '../../../src/sim/combat/charge';
import { createFury } from '../../../src/sim/sim';
import { perfectBot, recordFury } from '../../support/fury-bot';
import {
  continueSaved,
  furyState,
  prepare,
  prepareDoubles,
  runPlaying,
  seekTick,
  storedFury,
  tapsIn,
} from '../fury-fixtures';
import { applied } from '../fury-probes';

declare global {
  interface Window {
    furyTestPad: { down: number[]; reads: number };
  }
}

/** A neutral standard controller at boot. Browser frames keep polling while the test holds the sim. */
async function controller(page: Page) {
  await page.addInitScript(() => {
    window.furyTestPad = { down: [], reads: 0 };
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => {
        const pad = window.furyTestPad;
        pad.reads++;
        return [
          {
            mapping: 'standard',
            index: 0,
            connected: true,
            timestamp: 0,
            buttons: Array.from({ length: 17 }, (_, button) => ({
              pressed: pad.down.includes(button),
            })),
          },
        ];
      },
    });
  });
}

/** Wait for the real platform to consume a sample before changing the held buttons. */
async function sample(page: Page, ...down: number[]) {
  const previous = await page.evaluate((buttons) => {
    window.furyTestPad.down = buttons;
    return window.furyTestPad.reads;
  }, down);
  await page.waitForFunction(
    (reads) => window.furyTestPad.reads > reads,
    previous,
  );
}

test('a controller alone starts on the title, kicks both ways, pauses, resumes and retries with no held presses leaking', async ({
  page,
  context,
}) => {
  await prepare(context, {
    boot: { seed: 11, hold: true },
    save: { tutorialDone: true },
  });
  await controller(page);
  await page.goto('/');
  const start = page.getByRole('button', { name: 'Start kicking' });
  await expect(start).toBeVisible();
  await sample(page, 13);
  await expect(start).toBeFocused();
  await expect(start).toHaveCSS('outline-style', 'solid');
  await sample(page, 0);
  const guide = page.getByRole('dialog', { name: 'Controls' });
  const play = guide.getByRole('button', { name: 'Play', exact: true });
  await expect(play).toBeFocused();
  await expect(guide.locator('.fury-pad-key')).toHaveText([
    'LB / L1',
    'A / ✕',
    'RB / R1',
  ]);
  await expect(guide.locator('.fury-pad-key').first()).toBeVisible();
  await expect(guide.locator('.fury-keys').first()).toBeHidden();
  await sample(page);
  await sample(page, 0);
  await runPlaying(page);
  const pause = page.getByRole('button', { name: 'Pause', exact: true });
  await expect(pause).toBeVisible();
  await sample(page, 0, 4, 5);
  await seekTick(page, 2);
  expect(await page.evaluate(() => window.__kiln?.log().inputs)).toEqual([
    [1, 'L'],
    [1, { key: 'R', held: 'L' }],
  ]);
  await sample(page);
  await sample(page, 9, 0, 4);
  const paused = page.getByRole('dialog', { name: 'Paused' });
  await expect(paused).toBeVisible();
  await sample(page, 9);
  await expect(paused).toBeVisible();
  await sample(page);
  await sample(page, 9);
  await runPlaying(page);
  await expect(pause).toBeVisible();
  await sample(page, 0);
  await seekTick(page, 4);
  expect(await applied(page)).toEqual([
    'L',
    { key: 'R', held: 'L' },
    'cancel',
    'sDown',
  ]);
  await seekTick(page, 4500);
  const again = page.getByRole('button', { name: /^Again/ });
  await expect(again).toBeFocused();
  await sample(page, 0);
  expect((await furyState(page)).phase).toBe('dead');
  await sample(page);
  await sample(page, 0);
  await runPlaying(page);
  await expect(pause).toBeVisible();
  await seekTick(page, 2);
  expect((await furyState(page)).stop).toBe(0);
  expect(await applied(page)).toEqual([]);
  const retry = await furyState(page);
  expect(retry.goTick).toBe(504);
  await sample(page);
  await sample(page, 0, 4, 5);
  await seekTick(page, 503);
  const waiting = await furyState(page);
  expect(waiting.phase).toBe('intro');
  expect(waiting.pony).toEqual(retry.pony);
  expect(waiting.meter).toEqual(retry.meter);
  await seekTick(page, 504);
  expect((await furyState(page)).phase).toBe('wave');
  await sample(page);
  await sample(page, 5);
  await seekTick(page, 506);
  expect((await furyState(page)).pony.lastKick.side).toBe(1);
});

test('D-pad wraps to the bribe and the next perk claims one fresh controller press', async ({
  page,
  context,
}) => {
  const run = createFury({ seed: 11, perks: ['discount'] }).checkpoint;
  run.stop = 1;
  run.tally.coins = 57;
  const recording = recordFury(
    { seed: run.seed, resume: run },
    perfectBot,
    (state) => state.phase === 'pick',
    5000,
  );
  await prepare(context, {
    save: { run, tutorialDone: true },
    boot: { hold: true },
  });
  await controller(page);
  await page.goto('/');
  await expect(
    page.getByRole('button', { name: /Keep kicking/ }),
  ).toBeVisible();
  await sample(page, 0);
  await runPlaying(page);
  await sample(page);
  await seekTick(page, recording.end, tapsIn(recording));
  const loot = page.getByRole('region', { name: 'Choose a perk' });
  const bribe = loot.getByRole('button', { name: /Bribe the corpse/ });
  await expect(bribe).toBeEnabled();
  await sample(page, 14);
  await expect(bribe).toBeFocused();
  await sample(page, 0, 4);
  const paid = await furyState(page);
  expect(paid.tally.coins).toBe(recording.state.tally.coins - 10);
  await sample(page, 15);
  await expect(loot.locator('.fury-perk').first()).toBeFocused();
  await sample(page, 0, 5);
  expect((await furyState(page)).perks).toEqual(['discount', paid.offer[0]]);
});

test('a controller mutes locked music deliberately and keeps its focus hints through hover until a key is pressed', async ({
  page,
  context,
}) => {
  await prepare(context, {});
  await controller(page);
  await page.addInitScript(() => {
    Object.defineProperty(AudioContext.prototype, 'state', {
      get: () => 'suspended',
    });
    Object.defineProperty(AudioContext.prototype, 'resume', {
      value: () =>
        Promise.reject(
          new DOMException('Activation required', 'NotAllowedError'),
        ),
    });
  });
  await page.goto('/');
  const music = page.getByRole('button', { name: 'Music tap to enable' });
  const pad = page.locator('main.fury[data-kiln-pad]');
  await expect(music).toBeVisible();
  await sample(page);
  await expect(pad).toHaveCount(0);
  await music.focus();
  await sample(page, 0);
  const muted = page.getByRole('button', { name: 'Music off' });
  await expect(muted).toBeFocused();
  expect(JSON.parse((await storedFury(page)) ?? '{}')).toMatchObject({
    data: { music: false, effects: true },
  });
  await sample(page);
  await sample(page, 0);
  await expect(music).toBeFocused();
  expect(JSON.parse((await storedFury(page)) ?? '{}')).toMatchObject({
    data: { music: true, effects: true },
  });
  await sample(page);
  await page.getByRole('button', { name: 'Controls' }).hover();
  await expect(pad).toHaveCount(1);
  await expect(music).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(pad).toHaveCount(0);
});

test('a controller enters the rehearsal, retries with a trigger and leaves both menus without firing into a held run', async ({
  page,
  context,
}) => {
  await prepareDoubles(context);
  await controller(page);
  await page.goto('/');
  const moves = page.getByRole('button', { name: 'Moves', exact: true });
  await moves.focus();
  await sample(page, 0);
  const book = page.getByRole('dialog', { name: 'Moves' });
  await expect(book.getByRole('button', { name: 'Practice' })).toBeFocused();
  await sample(page);
  await sample(page, 0);
  const floor = page.getByRole('dialog', { name: 'Practice' });
  const reset = floor.getByRole('button', { name: 'Reset' });
  await expect(reset).toBeFocused();
  await expect(floor.locator('.fury-drums .fury-pad-only')).toHaveText([
    'LB / L1',
    'LT / L2',
    'A / ✕',
    'RB / R1',
  ]);
  await expect(
    floor.locator('.fury-drums .fury-key-only').first(),
  ).toBeHidden();
  await sample(page);
  await sample(page, 6);
  await expect(floor.locator('[data-result="wrong"]')).toContainText('POWER');
  const retry = floor.getByRole('button', { name: 'Retry' });
  await expect(retry).toBeFocused();
  await sample(page, 0);
  await expect(reset).toBeFocused();
  await sample(page);
  await sample(page, 4);
  await expect(floor.locator('.fury-steps i').first()).toHaveText('←');
  await sample(page, 4, 1);
  await expect(book.getByRole('button', { name: 'Practice' })).toBeFocused();
  await sample(page, 4);
  await sample(page, 4, 1);
  await expect(moves).toBeFocused();
  await expect(page.locator('canvas')).toHaveCount(0);
});

test('reconnecting a controller with SPECIAL held cancels the first charge and waits for a new press', async ({
  page,
  context,
}) => {
  const run = createFury({ seed: 11 }).checkpoint;
  run.stop = 19;
  run.tries = 1;
  run.tally.hits = 20;
  run.tally.drawnSpecial = 'copter';
  await prepare(context, {
    boot: { seed: 11, hold: true },
  });
  await controller(page);
  await continueSaved(
    page,
    { ...defaultFurySave(), tutorialDone: true, runs: 3, run },
    146,
  );
  expect((await furyState(page)).tally.drawnSpecial).toBe('copter');
  await sample(page, 0);
  await seekTick(page, 147);
  expect((await furyState(page)).meter.solo?.kind).toBe('gold');
  await page.evaluate(() => {
    const gamepad = navigator.getGamepads()[0];
    for (const name of ['gamepaddisconnected', 'gamepadconnected']) {
      const event = new Event(name);
      Object.defineProperty(event, 'gamepad', { value: gamepad });
      window.dispatchEvent(event);
    }
  });
  await sample(page, 0);
  await seekTick(page, 160);
  expect(await applied(page)).toEqual(['sDown', 'cancel']);
  const after = await furyState(page);
  expect([after.meter.special?.id, after.tally.drawnSpecial]).toEqual([
    undefined,
    'copter',
  ]);
  expect(specialReady(after)).toBe(true);
  await sample(page);
  await sample(page, 0);
  await sample(page);
  await seekTick(page, 162);
  expect((await furyState(page)).meter.special).toMatchObject({
    startTick: 161,
    id: 'copter',
  });
  expect((await applied(page)).slice(-2)).toEqual(['sDown', 'sUp']);
});
