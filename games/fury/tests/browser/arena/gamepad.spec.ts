import { expect, test } from '@playwright/test';
import { defaultFurySave } from '../../../src/save/save';
import { specialReady } from '../../../src/sim/combat/charge';
import { createFury } from '../../../src/sim/sim';
import { perfectBot, recordFury } from '../../support/fury-bot';
import {
  continueSaved,
  furyState,
  prepare,
  runPlaying,
  seekTick,
  storedFury,
  tapsIn,
} from '../fury-fixtures';
import { applied } from '../fury-probes';

import {
  mountStandardPad as controller,
  sampleFramePad as sample,
  sampleDrillPad as drill,
  keepKickingWithPad,
} from './controller';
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
  const first = page.getByRole('button', { name: 'From start', exact: true });
  await expect(first).toBeFocused();
  await sample(page);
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
  await sample(page, 0, 4, 5, 6);
  await seekTick(page, 2);
  expect(await page.evaluate(() => window.__kiln?.log().inputs)).toEqual([
    [1, 'L'],
    [1, 'R'],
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
  expect(await applied(page)).toEqual(['L', 'R', 'cancel', 'sDown']);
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

test('both controller shoulders held together on level 20 log one HOOF and YEET pair', async ({
  page,
  context,
}) => {
  const run = { ...createFury({ seed: 11 }).checkpoint, stop: 19 };
  await prepare(context, {
    boot: { hold: true },
    save: { tutorialDone: true, run },
  });
  await keepKickingWithPad(page);
  await sample(page, 4, 5);
  await seekTick(page, 2);
  await sample(page, 4, 5);
  await seekTick(page, 4);
  expect((await furyState(page)).stop).toBe(19);
  expect(await page.evaluate(() => window.__kiln?.log().inputs)).toEqual([
    [1, 'L'],
    [1, { key: 'R', held: 'L' }],
  ]);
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
  await keepKickingWithPad(page);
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

test('a controller earns two acts without focus changes and exits with B while a shoulder stays held', async ({
  page,
  context,
}) => {
  const run = { ...createFury({ seed: 11 }).checkpoint, stop: 23 };
  await prepare(context, {
    save: { run, tutorialDone: true },
    boot: { seed: 11 },
  });
  await page.clock.install();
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
  const title = floor.getByRole('heading');
  await expect(title).toBeFocused();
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
  await expect(title).toBeFocused();
  await sample(page, 0);
  await expect(floor.locator('[data-result="wrong"]')).toContainText('POWER');
  await sample(page);
  // Protocol round trips between HOOFs must not spend the player's 350 ms.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  const presses = floor.locator('.fury-steps i');
  const stage = floor.locator('.fury-practice-window');
  for (let i = 0; i < 2; i++) {
    await drill(page, 4);
    await drill(page, 4);
    await expect(presses).toHaveText(['←']);
    await expect(stage).toHaveAttribute('data-playing', 'false');
    await drill(page);
    await drill(page, 4);
    await expect(presses).toHaveText(['←', '←']);
    await drill(page);
    await drill(page, 6);
    await drill(page);
    await drill(page, 0);
    await expect(presses).toHaveText(['←', '←', '↓', '↑']);
    await expect(floor.locator('[data-result="complete"]')).toContainText(
      'Nailed it!',
    );
    await expect(stage).toHaveAttribute('data-playing', 'true');
    await expect(title).toBeFocused();
    await drill(page);
  }
  await page.clock.resume();
  await sample(page, 4);
  await expect(floor.locator('.fury-steps i')).toHaveText(['←']);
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
  await controller(page, 'DualSense Wireless Controller');
  await continueSaved(
    page,
    { ...defaultFurySave(), tutorialDone: true, runs: 3, run },
    146,
  );
  expect((await furyState(page)).tally.drawnSpecial).toBe('copter');
  await sample(page, 0);
  await seekTick(page, 147);
  const arena = page.getByRole('region', { name: 'Arena' });
  const prompts = /L1.*HOOF.*R1.*YEET.*Cross.*SPECIAL.*L2.*Options.*Circle/;
  await expect(arena).toHaveAccessibleDescription(prompts);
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
  await expect(arena).not.toHaveAccessibleDescription(prompts);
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
  await seekTick(page, 164);
  await expect(arena).toHaveAccessibleDescription(prompts);
  expect((await furyState(page)).meter.solo).toMatchObject({
    kind: 'gold',
    untilTick: 165,
  });
  await seekTick(page, 165);
  expect((await furyState(page)).meter.special).toMatchObject({
    startTick: 165,
    id: 'copter',
  });
  expect((await applied(page)).slice(-2)).toEqual(['sDown', 'sUp']);
});
