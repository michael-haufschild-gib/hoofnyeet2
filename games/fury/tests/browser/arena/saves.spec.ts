import { test } from '@playwright/test';
import { decodeSave, encodeSave } from '../../../../../packages/core/src/index';
import { defaultFurySave, FURY_SAVE } from '../../../src/save/save';
import { specialCharge } from '../../../src/sim/combat/charge';
import type { Checkpoint } from '../../../src/sim/types/types';
import {
  storedFury,
  FIFTH_LEVEL,
  continueFifth,
  continueSaved,
  openSavedTitle,
  expect,
  furyState,
  prepare,
  runPlaying,
  seekTick,
  startRun,
} from '../fury-fixtures';

test('a title left open while another tab advances preserves the newer level when changing sound', async ({
  page,
  context,
}) => {
  await prepare(context, {});
  await page.goto('/');
  await expect(
    page.getByRole('button', { name: 'Start kicking' }),
  ).toBeVisible();
  const other = await context.newPage();
  await other.goto('/');
  const updated = { ...defaultFurySave(), run: FIFTH_LEVEL, best: 8211 };
  await other.evaluate(([key, value]) => localStorage.setItem(key, value), [
    FURY_SAVE.key,
    encodeSave(FURY_SAVE, updated),
  ] as const);
  await other.close();
  await expect(
    page.getByRole('button', { name: /Keep kicking.*level 5/ }),
  ).toBeVisible();
  // A tab can return with playback locked. Wake it without changing either preference.
  await page.keyboard.press('Tab');
  const sound = page.getByRole('button', { name: 'Sound on', exact: true });
  await expect(sound).toHaveAttribute('aria-pressed', 'true');
  expect(await storedFury(page)).toBe(encodeSave(FURY_SAVE, updated));
  await sound.click();
  await expect(
    page.getByRole('button', { name: 'Sound off', exact: true }),
  ).toHaveAttribute('aria-pressed', 'false');
  await expect
    .poll(() => storedFury(page))
    .toBe(encodeSave(FURY_SAVE, { ...updated, effects: false }));
});

test('another tab changing the same level’s loot pauses the old ride and keeps the new pick on return', async ({
  page,
  context,
}) => {
  const save = { ...defaultFurySave(), tutorialDone: true, run: FIFTH_LEVEL };
  await prepare(context, { save, boot: { hold: true } });
  await page.goto('/');
  await startRun(page, 'Keep kicking');
  await seekTick(page, 20);
  const other = await context.newPage();
  await other.goto('/');
  const run: Checkpoint = { ...FIFTH_LEVEL, perks: ['teapot', 'eyes'] };
  const next = encodeSave(FURY_SAVE, { ...save, run });
  await other.evaluate(([key, text]) => localStorage.setItem(key, text), [
    FURY_SAVE.key,
    next,
  ] as const);
  await other.close();
  await expect(page.getByRole('alert')).toContainText(
    'Your save changed elsewhere',
  );
  expect(await page.evaluate(() => window.__kiln?.run.status.get().kind)).toBe(
    'paused',
  );
  const back = page.getByRole('button', { name: 'Back to the title' });
  await expect(back).toBeFocused();
  await expect(page.getByRole('button')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('button', { name: /Keep kicking.*level 5/ }),
  ).toBeVisible();
  expect(await storedFury(page)).toBe(next);
  await startRun(page, 'Keep kicking');
  expect((await furyState(page)).checkpoint).toEqual(run);
});

test('a full disk during a death keeps Again playable across a peer mute and the next save includes both attempts', async ({
  page,
  context,
}) => {
  await continueFifth(page);
  await seekTick(page, 20);
  const before = await storedFury(page);
  await page.evaluate((key) => {
    const put = Reflect.get(Storage.prototype, 'setItem');
    Object.defineProperty(Storage.prototype, 'setItem', {
      configurable: true,
      value(this: Storage, name: string, text: string) {
        if (name === key) throw new DOMException('full', 'QuotaExceededError');
        return Reflect.apply(put, this, [name, text]);
      },
    });
    window.addEventListener('storage', (e) => {
      if (e.key === key)
        Object.defineProperty(Storage.prototype, 'setItem', {
          configurable: true,
          value: put,
        });
    });
  }, FURY_SAVE.key);
  await seekTick(page, 4500);
  const again = page.getByRole('button', { name: /^Again/ });
  await expect(again).toBeVisible();
  expect(await storedFury(page)).toBe(before);
  const other = await context.newPage();
  await other.goto('/');
  const peer = decodeSave(FURY_SAVE, () => before);
  expect(peer.from).toBe('current');
  expect(peer.value.run?.tally.hits).toBe(6);
  expect(peer.value.run?.tally).not.toHaveProperty('carriedKicks');
  const muted = encodeSave(FURY_SAVE, { ...peer.value, music: false });
  await other.evaluate(([key, text]) => localStorage.setItem(key, text), [
    FURY_SAVE.key,
    muted,
  ] as const);
  await other.close();
  await again.click();
  await runPlaying(page);
  const retry = await furyState(page);
  expect(retry.checkpoint.tries).toBe(3);
  expect(specialCharge(retry)).toBe(0);
  expect(retry.meter.rage).toBe(0);
  await seekTick(page, 4500);
  await expect(again).toBeVisible();
  const current = await storedFury(page);
  const saved = decodeSave(FURY_SAVE, () => current);
  expect(saved.from).toBe('current');
  expect(saved.value).toMatchObject({
    music: false,
    run: { stop: 4, tries: 4, tally: { deaths: 2, hits: 6, forfeitedAt: 6 } },
  });
  expect(saved.value.run?.tally).not.toHaveProperty('carriedKicks');
});

test('a ten-kick v11 bank in another tab becomes a full grin on Continue and keeps its fill through pause', async ({
  page,
  context,
}) => {
  const run: Checkpoint = {
    ...FIFTH_LEVEL,
    stop: 30,
    perks: [...FIFTH_LEVEL.perks, 'fridge', 'sheepish', 'frog', 'coil'],
    tally: {
      ...FIFTH_LEVEL.tally,
      orbitalAt: 2,
      hits: 20,
      lastSpecial: { atHit: 10, uses: 1 },
    },
  };
  const save = { ...defaultFurySave(), tutorialDone: true, run };
  await prepare(context, { boot: { hold: true } });
  await continueSaved(page, save, 180);
  const original = await furyState(page);
  expect(original.checkpoint).toEqual(run);
  expect(specialCharge(original)).toBe(10);
  const peer = await context.newPage();
  await peer.goto('/');
  const legacy = { ...run, tally: { ...run.tally, cooldownTicks: 2641 } };
  await peer.evaluate(([key, text]) => localStorage.setItem(key, text), [
    FURY_SAVE.key,
    JSON.stringify({ version: 11, data: { ...save, run: legacy } }),
  ] as const);
  await peer.close();
  await expect(page.getByRole('alert')).toContainText(
    'Your save changed elsewhere',
  );
  await page.getByRole('button', { name: 'Back to the title' }).click();
  await startRun(page, 'Keep kicking');
  const state = await furyState(page);
  expect(state.checkpoint).toEqual({
    ...run,
    tally: { ...run.tally, carriedKicks: 10 },
  });
  expect(state.tally).not.toHaveProperty('cooldownTicks');
  expect(specialCharge(state)).toBe(20);
  await seekTick(page, 180);
  expect(specialCharge(await furyState(page))).toBe(20);
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(
    page.getByRole('button', { name: 'Back to the violence' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Back to the violence' }).click();
  await runPlaying(page);
  expect(specialCharge(await furyState(page))).toBe(20);
});

test('after a failed Continue the first fight keeps its charge and an offline rematch forfeits it through reload', async ({
  page,
  context,
}) => {
  const run = { ...FIFTH_LEVEL, tries: 0, rage: 0.45 };
  await prepare(context, { boot: { hold: true } });
  const torso = /\/art\/sprites\/torso\.webp(?:\?|$)/;
  await page.route(torso, (route) => route.fulfill({ status: 404 }));
  await openSavedTitle(page, { ...defaultFurySave(), tutorialDone: true, run });
  await page.getByRole('button', { name: /Keep kicking.*level 5/ }).click();
  const retry = page.getByRole('button', { name: 'Try again' });
  await expect(retry).toBeFocused();
  const held = await storedFury(page);
  expect(decodeSave(FURY_SAVE, () => held).value.run).toEqual(run);
  await page.unroute(torso);
  await retry.press('Enter');
  await runPlaying(page);
  const first = await furyState(page);
  expect([first.meter.rage, specialCharge(first)]).toEqual([0.45, 5]);
  await context.setOffline(true);
  await seekTick(page, 4500);
  const report = page.getByRole('region', { name: 'Results' });
  await expect(report.getByText(/Killed by /)).toBeVisible();
  const again = report.getByRole('button', { name: /^Again/ });
  await expect(again).toBeFocused();
  await again.press('Enter');
  await runPlaying(page);
  await seekTick(page, 2);
  const fresh = await furyState(page);
  expect([fresh.stop, fresh.perks, fresh.tally.score]).toEqual([
    run.stop,
    run.perks,
    run.tally.score,
  ]);
  expect([
    fresh.meter.rage,
    specialCharge(fresh),
    fresh.checkpoint.tries,
  ]).toEqual([0, 0, 1]);
  await context.setOffline(false);
  await page.reload();
  await startRun(page, 'Keep kicking');
  const cold = await furyState(page);
  expect([cold.stop, cold.perks, cold.tally.score]).toEqual([
    run.stop,
    run.perks,
    run.tally.score,
  ]);
  expect([cold.meter.rage, specialCharge(cold), cold.checkpoint.tries]).toEqual(
    [0, 0, 1],
  );
});
