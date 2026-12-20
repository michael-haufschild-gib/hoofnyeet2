import { sampleFramePad as sample, keepKickingWithPad } from './controller';
import { expect, test, type Page } from '@playwright/test';
import { defaultFurySave } from '../../../src/save/save';
import { createFury } from '../../../src/sim/sim';
import { STEP } from '../../../src/sim/tuning';
import { finishTime } from '../../../src/ui/fury-stats';
import { GADGETS, PERK_IDS } from '../../../src/sim/types/perk-ids';
import { perfectBot, recordFury } from '../../support/fury-bot';
import {
  callFury,
  continueToTray,
  furyState,
  openSavedTitle,
  prepare,
  runPlaying,
  seekTick,
  startRun,
  storedFury,
  tapsIn,
} from '../fury-fixtures';

function observeMedia(page: Page) {
  const paths: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (/^\/(?:art|arcade|audio|fonts)\//.test(path)) paths.push(path);
  });
  return paths;
}

test('the first ticket rehearses the earned move on the arena canvas with the perk offer and gold untouched', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const run = await continueToTray(page, 18);
  const ticket = page.getByRole('button', {
    name: 'New POWER 1 · Contempt of Hoof · Details',
  });
  await expect(ticket).toBeVisible();
  const saved = await storedFury(page);
  const arena = await furyState(page);
  const paths = observeMedia(page);
  await ticket.click();
  const detail = page.getByRole('dialog', { name: 'Contempt of Hoof' });
  await expect(detail.getByRole('listitem')).toHaveCount(4);
  await expect(detail).toContainText('HOOF twice. POWER, then SPECIAL.');
  await expect(detail).toContainText('Keeps your SPECIAL');
  await detail.getByRole('button', { name: 'Stop Contempt of Hoof' }).click();
  await expect(
    detail.getByRole('button', { name: 'Replay Contempt of Hoof' }),
  ).toBeVisible();
  await detail.getByRole('button', { name: 'Practice' }).click();
  const studio = page.locator('dialog.fury-studio');
  await expect(studio).toContainText('Contempt of Hoof');
  await expect(studio.locator('.fury-practice-window')).toBeVisible();
  await studio.getByRole('button', { name: 'Back' }).click();
  await expect(detail.getByRole('button', { name: 'Practice' })).toBeFocused();
  await expect(
    detail.getByRole('button', { name: 'Replay Contempt of Hoof' }),
  ).toBeVisible();
  await page.setViewportSize({ width: 320, height: 480 });
  await expect(detail.getByRole('button', { name: 'Practice' })).toBeInViewport(
    { ratio: 1 },
  );
  await page.keyboard.press('Escape');
  await runPlaying(page);
  await expect(ticket).toBeFocused();
  expect(await furyState(page)).toEqual(arena);
  expect(await storedFury(page)).toEqual(saved);
  expect(paths).toEqual([]);
  await page.locator('.fury-perk').first().click();
  await runPlaying(page);
  await seekTick(page, run.end + 75);
  expect((await furyState(page)).phase).toBe('travel');
  await expect(ticket).toBeVisible();
  await seekTick(page, run.end + 260);
  await expect(ticket).toHaveCount(0);
  expect((await furyState(page)).stop).toBe(19);
  await expect(page.locator('#fury-pads')).toContainText(/power/i);
});

test('a reduced-motion award shows its last pose first and a requested performance ends without advancing the world', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await continueToTray(page, 22);
  await page.getByRole('button', { name: /New POWER 2 ·/ }).click();
  const detail = page.locator('dialog.fury-lesson');
  const film = detail.locator('.fury-reel-screen');
  await expect(film).toHaveAccessibleName(/^Play /);
  const state = await furyState(page);
  await callFury(page, 'release');
  await film.click();
  await expect(film).toHaveAccessibleName(/^Replay /);
  expect(await furyState(page)).toEqual(state);
  await detail.getByRole('button', { name: 'Back' }).click();
  await runPlaying(page);
  await expect(page.locator('.fury-perks .fury-unlock')).toBeFocused();
});

test('a sold-out shop still teaches page fifty after the knockout and clears the ticket when the new world lands', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 568, height: 320 });
  const seed = 11;
  const run = {
    ...createFury({ seed }).checkpoint,
    stop: 195,
    perks: [...PERK_IDS, ...GADGETS, ...GADGETS],
  };
  const plan = recordFury(
    { seed, resume: run },
    perfectBot,
    (s) => s.phase === 'travel',
    9000,
  );
  expect(plan.state.phase).toBe('travel');
  await prepare(context, { boot: { hold: true, seed } });
  await openSavedTitle(page, { ...defaultFurySave(), tutorialDone: true, run });
  await startRun(page, 'Keep kicking');
  const ticket = page.getByRole('button', {
    name: 'New POWER 50 · Factory Reset · Details',
  });
  await seekTick(page, plan.end - 350, tapsIn(plan));
  expect((await furyState(page)).phase).toBe('clear');
  await expect(ticket).toHaveCount(0);
  await seekTick(page, plan.end - 135);
  await expect(ticket).toBeVisible();
  const board = page.locator('.fury-splits');
  const reading = finishTime(Math.round((await furyState(page)).since / STEP));
  await expect(board.locator('dt')).toHaveText(['Level', 'Run since update']);
  await expect(board.locator('dd')).toHaveText([reading, reading]);
  await seekTick(page, plan.end);
  await runPlaying(page);
  await seekTick(page, plan.end + 80);
  expect((await furyState(page)).phase).toBe('travel');
  await expect(board.locator('dd')).toHaveText([reading, reading]);
  await ticket.click();
  const sheet = page.getByRole('dialog', { name: 'Factory Reset' });
  await expect(sheet.getByRole('listitem')).toHaveCount(9);
  await expect(sheet).toContainText('Both within 33 ms.');
  await expect(sheet).toContainText('Each next press within 350 ms.');
  await expect(sheet.getByRole('button', { name: 'Practice' })).toBeInViewport({
    ratio: 0.98,
  });
  await page.setViewportSize({ width: 320, height: 480 });
  await expect(sheet.getByRole('button', { name: 'Practice' })).toBeInViewport({
    ratio: 1,
  });
  await page.keyboard.press('Escape');
  await runPlaying(page);
  await expect(ticket).toBeFocused();
  await seekTick(page, plan.end + 260);
  await expect(ticket).toHaveCount(0);
  await expect(board).toHaveCount(0);
  expect((await furyState(page)).stop).toBe(196);
});

test('a controller directs the victory ticket explicitly and keeps its usual first-card pick without a direction', async ({
  page,
  context,
}) => {
  const seed = 11;
  const run = { ...createFury({ seed }).checkpoint, stop: 18 };
  const plan = recordFury(
    { seed, resume: run },
    perfectBot,
    (s) => s.phase === 'pick',
    6600,
  );
  await prepare(context, {
    boot: { seed, hold: true },
    save: { run, tutorialDone: true },
  });
  await keepKickingWithPad(page);
  await seekTick(page, plan.end - 140, tapsIn(plan));
  const ticket = page.getByRole('button', { name: /New POWER 1 ·/ });
  await expect(ticket).toBeVisible();
  await sample(page, 0);
  await expect(ticket).toBeVisible();
  await sample(page, 15);
  await expect(ticket).toBeFocused();
  await sample(page, 0);
  const detail = page.getByRole('dialog', { name: 'Contempt of Hoof' });
  await expect(detail).toBeVisible();
  await sample(page, 1);
  await runPlaying(page);
  await expect(ticket).toBeFocused();
  await sample(page);
  await seekTick(page, plan.end);
  await expect(page.locator('.fury-perks')).toBeFocused();
  await sample(page, 0);
  expect((await furyState(page)).perks).toEqual([
    'fridge',
    'sheepish',
    plan.state.offer[0],
  ]);
});
