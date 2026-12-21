import { test, type Locator, type Page } from '@playwright/test';
import { defaultFurySave, FURY_SAVE } from '../../src/save/save';
import { perfectBot, recordFury } from '../support/fury-bot';
import {
  storedFury,
  FIFTH_LEVEL,
  continueFifth,
  expect,
  furyState,
  openSavedTitle,
  prepare,
  runPlaying,
  seekTick,
  tapsIn,
} from './fury-fixtures';

async function resumeOldRun(page: Page, before: string | null) {
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await page.getByRole('button', { name: 'Flee to the title' }).click();
  const resume = page.getByRole('button', { name: /Keep kicking.*level 5/ });
  await expect(resume).toBeVisible();
  expect(await storedFury(page)).toBe(before);
  await resume.click();
  await runPlaying(page);
  expect((await furyState(page)).checkpoint).toEqual(FIFTH_LEVEL);
}

const TORSO = /\/art\/sprites\/torso\.webp(?:\?|$)/;

test('a missing first-wave picture keeps the old checkpoint through a new run, a successful retry and an early quit', async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (reason) => errors.push(reason.message));
  await prepare(context, {
    save: { tutorialDone: true, run: FIFTH_LEVEL },
    boot: { hold: true },
  });
  await page.route(TORSO, (route) => route.fulfill({ status: 404 }));
  await page.goto('/');
  const fresh = page.getByRole('button', { name: 'New run' });
  await expect(fresh).toBeVisible();
  const before = await storedFury(page);
  expect(JSON.parse(before ?? '{}')).toMatchObject({
    version: 20,
    data: { run: FIFTH_LEVEL },
  });

  const missing = page.waitForResponse(TORSO);
  await fresh.click();
  await page.getByRole('button', { name: 'From start', exact: true }).click();
  await page.keyboard.press('Enter');
  expect((await missing).status()).toBe(404);
  expect(await storedFury(page)).toBe(before);
  await expect(page.getByRole('alert')).toContainText(/load/i);
  const retry = page.getByRole('button', { name: 'Try again' });
  await expect(retry).toBeFocused();
  await page.unroute(TORSO);
  await retry.click();
  await runPlaying(page);
  expect((await furyState(page)).stop).toBe(0);
  await resumeOldRun(page, before);
  expect(errors).toEqual([]);
});

test('a title opened with a save from a newer version warns the player and never overwrites it', async ({
  page,
  context,
}) => {
  const newer = JSON.stringify({
    version: FURY_SAVE.version + 1,
    data: { run: FIFTH_LEVEL },
  });
  await prepare(context, {});
  await context.addInitScript(
    ([key, value]) => localStorage.setItem(key, value),
    [FURY_SAVE.key, newer] as const,
  );
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText(/newer version/i);
  // Firefox can still be waiting for a gesture before a mute is possible.
  await page.getByRole('button', { name: 'Controls', exact: true }).click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  expect(await storedFury(page)).toBe(newer);
  await page.getByRole('button', { name: 'Music on' }).click();
  await expect(page.getByRole('button', { name: 'Music off' })).toBeVisible();
  await expect(page.getByRole('alert')).toContainText(/newer version/i);
  expect(await storedFury(page)).toBe(newer);
});

async function playFree(page: Page, level = 1) {
  const free = page.getByRole('button', { name: 'Free Play', exact: true });
  await expect(free).toBeVisible();
  const before = await storedFury(page);
  await free.click();
  const picker = page.getByRole('dialog', { name: 'Free Play', exact: true });
  await expect(picker).toHaveJSProperty('open', true);
  const field = picker.getByRole('spinbutton', { name: 'Level', exact: true });
  await expect(field).toHaveValue('1');
  if (level !== 1) await field.fill(String(level));
  await picker
    .getByRole('button', { name: `Play level ${level}`, exact: true })
    .click();
  const guide = page.getByRole('dialog', { name: 'Controls' });
  await expect(guide).toBeVisible();
  await expect(guide.locator('#fury-replace')).toHaveCount(0);
  await guide.getByRole('button', { name: 'Play', exact: true }).click();
  return before;
}

test('Free Play skips the first lesson and leaves scores and records untouched through death, Again and reload', async ({
  page,
  context,
}) => {
  await prepare(context, { boot: { hold: true, seed: 11 } });
  await openSavedTitle(page, { ...defaultFurySave(), kills: 3 });
  const before = await playFree(page);
  expect(JSON.parse(before ?? '{}')).toMatchObject({
    data: { kills: 3, tutorialDone: false, best: 0, run: null },
  });
  await runPlaying(page);
  const first = { seed: 11, stop: 0, tutorial: false, perks: [] };
  expect(await furyState(page)).toMatchObject(first);
  const opener = recordFury({ seed: 11 }, perfectBot, (s) => s.tally.score > 0);
  await seekTick(page, 5000, tapsIn(opener));
  const dead = await furyState(page);
  expect(dead.phase).toBe('dead');
  expect(dead.tally.score).toBeGreaterThan(0);
  const report = page.getByRole('region', { name: 'Coroner’s report' });
  await expect(report).toContainText('Free Play · Level 1');
  await expect(report.getByText('Kills', { exact: true })).toBeVisible();
  await expect(report.getByText('Best', { exact: true })).toHaveCount(0);
  await expect(report).not.toContainText('New record!');
  expect(await storedFury(page)).toBe(before);
  await page.getByRole('button', { name: /^Again/ }).click();
  await runPlaying(page);
  expect(await furyState(page)).toMatchObject({
    ...first,
    checkpoint: { tries: 1 },
  });
  await seekTick(page, 240);
  expect(await storedFury(page)).toBe(before);
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'Start kicking' }),
  ).toBeVisible();
  expect(await storedFury(page)).toBe(before);
});

test('a failed Free Play launch retries the chosen level and returns to the untouched campaign', async ({
  page,
  context,
}) => {
  await prepare(context, {
    save: { tutorialDone: true, run: FIFTH_LEVEL },
    boot: { hold: true, seed: 11 },
  });
  await page.route(TORSO, (route) => route.fulfill({ status: 404 }));
  await page.goto('/');
  const before = await playFree(page, 7);
  const retry = page.getByRole('button', { name: 'Try again' });
  await expect(retry).toBeFocused();
  expect(await storedFury(page)).toBe(before);
  await page.unroute(TORSO);
  await retry.click();
  await runPlaying(page);
  const state = await furyState(page);
  expect(state).toMatchObject({ seed: 11, stop: 6, tutorial: false });
  expect(state.perks).toHaveLength(6);
  await resumeOldRun(page, before);
});

/** Hold one decoded picture until after launch fails. The other three reach the loader normally. */
async function watchPictures(page: Page) {
  await page.evaluate(() => {
    const pictures: ImageBitmap[] = [];
    const decode = window.createImageBitmap;
    const hold = new Promise<void>((resolve) => {
      Reflect.set(window, 'finishLastPicture', resolve);
    });
    Reflect.set(window, 'runPictures', pictures);
    Reflect.set(window, 'createImageBitmap', async (...args: unknown[]) => {
      const decoded: ImageBitmap = await Reflect.apply(decode, window, args);
      if (!(args[0] instanceof Blob)) return decoded;
      if (pictures.length < 4) {
        pictures.push(decoded);
        if (pictures.length === 4) await hold;
      }
      return decoded;
    });
  });
}

test('a failed launch closes decoded bitmaps including a picture that completes after cancellation', async ({
  page,
  context,
}) => {
  await prepare(context, { boot: { hold: true } });
  await page.goto('/');
  await page.getByRole('button', { name: 'Start kicking' }).click();
  await page.getByRole('button', { name: 'From start', exact: true }).click();
  const play = page.getByRole('button', { name: 'Play', exact: true });
  await expect(play).toBeVisible();
  await watchPictures(page);
  await page.route(TORSO, async (route) => {
    await page.waitForFunction(
      () => Reflect.get(window, 'runPictures').length === 4,
    );
    await route.fulfill({ status: 404 });
  });
  await play.click();
  await expect(page.getByRole('alert')).toContainText(/load/i);
  const dimensions = () =>
    page.evaluate(() => {
      const pictures: ImageBitmap[] = Reflect.get(window, 'runPictures');
      return pictures.map((picture) => picture.width);
    });
  const held = await dimensions();
  await page.evaluate(() =>
    Reflect.apply(Reflect.get(window, 'finishLastPicture'), window, []),
  );
  expect(held.slice(0, 3)).toEqual([0, 0, 0]);
  expect(held[3]).toBeGreaterThan(0);
  await expect.poll(dimensions).toEqual([0, 0, 0, 0]);
});

function hitTarget(button: Locator) {
  return button.evaluate((key) => {
    const { x, y, width, height } = key.getBoundingClientRect();
    return {
      x: Math.round(x + width / 2),
      y: Math.round(y + height / 2),
      width: Math.round(width),
      height: Math.round(height),
    };
  });
}

test('Again opens 350 ms into the death, ignores a held key and restarts from one new press before the report', async ({
  page,
}) => {
  const wide = { width: 1280, height: 720 };
  await page.setViewportSize(wide);
  await page.clock.install();
  await continueFifth(page);
  await seekTick(page, 4);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 200));
  await page.keyboard.down('Enter');
  await seekTick(page, 4500);
  const again = page.getByRole('button', { name: /^Again/ });
  const report = page.getByRole('region', { name: 'Coroner’s report' });
  await expect(page.getByRole('button', { name: 'Pause' })).toHaveCount(0);
  expect((await furyState(page)).phase).toBe('dead');
  await page.clock.runFor(349);
  await expect(again).toHaveCount(0);
  await page.clock.runFor(1);
  await expect(again).toBeFocused();
  const cause = page
    .getByRole('region', { name: 'Rematch' })
    .getByText(/Killed by /);
  await expect(cause).toBeHidden();
  const spot = await hitTarget(again);
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(report).toHaveCount(0);
  expect((await furyState(page)).phase).toBe('dead');
  await page.keyboard.press('Enter');
  await runPlaying(page);
  const retry = await furyState(page);
  expect(retry.stop).toBe(FIFTH_LEVEL.stop);
  expect(retry.tally.score).toBe(FIFTH_LEVEL.tally.score);
  expect(retry.perks).toEqual(FIFTH_LEVEL.perks);
  await page.keyboard.down('Space');
  await seekTick(page, 4500);
  await expect(page.getByRole('button', { name: 'Pause' })).toHaveCount(0);
  await page.mouse.move(spot.x, spot.y);
  await page.mouse.down();
  await page.clock.runFor(350);
  await expect(again).toBeFocused();
  await page.mouse.up();
  await page.keyboard.up('Space');
  expect((await furyState(page)).phase).toBe('dead');
  expect(await hitTarget(again)).toEqual(spot);
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(cause).toBeInViewport({ ratio: 1 });
  await expect(again).toBeInViewport({ ratio: 1 });
  const killer = await cause.textContent();
  await page.setViewportSize(wide);
  await expect(cause).toBeHidden();
  await page.clock.runFor(1149);
  await expect(report).toHaveCount(0);
  await page.clock.runFor(1);
  await expect(report.getByText(/Killed by /)).toBeVisible();
  expect(await report.getByText(/Killed by /).textContent()).toBe(killer);
  await expect(again).toBeFocused();
  expect(await hitTarget(again)).toEqual(spot);
  expect(
    await again.evaluate(
      (button, point) =>
        button.contains(document.elementFromPoint(point.x, point.y)),
      spot,
    ),
  ).toBe(true);
  await page.keyboard.press('Space');
  await runPlaying(page);
  expect((await furyState(page)).seed).toBe(FIFTH_LEVEL.seed);
});

test('a missing Nunito face blocks a saved launch through held Enter until a fresh Retry restores it', async ({
  page,
  context,
}) => {
  await prepare(context, {
    save: { tutorialDone: true, run: FIFTH_LEVEL },
    boot: { hold: true },
  });
  let online = false;
  let requests = 0;
  await page.route(
    (url) => url.pathname === '/fonts/nunito-regular.woff2',
    (route) => {
      requests++;
      return online ? route.continue() : route.fulfill({ status: 404 });
    },
  );
  await page.goto('/');
  const keep = page.getByRole('button', { name: /Keep kicking.*level 5/ });
  await keep.focus();
  const before = await storedFury(page);
  await page.keyboard.down('Enter');
  const retry = page.getByRole('button', { name: 'Try again' });
  await expect(retry).toBeFocused();
  await expect(page.getByRole('button', { name: 'Pause' })).toHaveCount(0);
  const attempts = requests;
  expect(attempts).toBeGreaterThan(0);

  online = true;
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(retry).toBeFocused();
  expect(await storedFury(page)).toBe(before);
  await page.keyboard.press('Enter');
  await runPlaying(page);
  const state = await furyState(page);
  expect(state.step).toBe(0);
  expect(state.checkpoint).toEqual(FIFTH_LEVEL);
  expect(requests).toBeGreaterThan(attempts);
  const restored = await page.evaluate(() =>
    [...document.fonts].some(
      (face) =>
        face.family.includes('Nunito') &&
        face.weight.startsWith('400') &&
        face.status === 'loaded',
    ),
  );
  expect(restored).toBe(true);
});
