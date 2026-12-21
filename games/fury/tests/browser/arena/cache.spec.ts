import { test, type Page } from '@playwright/test';
import { decodeSave, encodeSave } from '../../../../../packages/core/src/index';
import { perfectBot, recordFury, specialBot } from '../../support/fury-bot';
import { FURY_SAVE } from '../../../src/save/save';
import { createFury } from '../../../src/sim/sim';
import {
  continueFifth,
  expect,
  furyState,
  prepare,
  runPlaying,
  seekTick,
  type SeekTaps,
  tapsIn,
  startRun,
  storedFury,
} from '../fury-fixtures';

const FILE = /\.(webp|wasm|mp3|woff2)$/;

function arrivals(page: Page) {
  const files: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && FILE.test(url.pathname))
      files.push(url.pathname);
  });
  return files;
}

test('a peer resetting the lesson after a Farm death keeps offline Again on the prepared procedural waves', async ({
  page,
  context,
}) => {
  const seed = 11;
  await prepare(context, {
    save: { tutorialDone: true },
    boot: { hold: true, seed },
  });
  const files = arrivals(page);
  await page.goto('/');
  await startRun(page);
  expect(files).not.toContain('/arcade/riot.webp');
  expect(files).not.toContain('/arcade/cast/wingnuts.webp');
  expect((await furyState(page)).tutorial).toBe(false);
  await seekTick(page, 5000);
  const again = page.getByRole('button', { name: /^Again/ });
  await expect(again).toBeVisible();
  const before = await storedFury(page);
  const { value } = decodeSave(FURY_SAVE, () => before);
  expect(value).toMatchObject({
    tutorialDone: true,
    run: { stop: 0, tries: 1 },
  });
  const peer = await context.newPage();
  await peer.goto('/');
  await peer.evaluate(([key, text]) => localStorage.setItem(key, text), [
    FURY_SAVE.key,
    encodeSave(FURY_SAVE, { ...value, tutorialDone: false }),
  ] as const);
  await peer.close();
  await expect
    .poll(() => page.evaluate(() => window.__kiln?.run.save.get()))
    .toMatchObject({ tutorialDone: false, run: value.run });
  const play = recordFury(
    { seed, resume: value.run, retry: 'death' },
    perfectBot,
    (s) => s.phase === 'clear',
  );
  const at = files.length;
  await context.setOffline(true);
  await again.click();
  await runPlaying(page);
  expect((await furyState(page)).tutorial).toBe(false);
  await seekTick(page, play.end, tapsIn(play));
  expect(await furyState(page)).toMatchObject({
    stop: 0,
    phase: 'clear',
    tally: { bosses: 1 },
  });
  expect(files.slice(at)).toEqual([]);
});

test('an offline Continue opens the inventory, spends a special, dies, shows the result and plays Again with no media requests', async ({
  page,
  context,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await continueFifth(page);
  const files = arrivals(page);
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.locator('.fury-pockets').click();
  const gear = page.locator('.fury-inventory .fury-machine-icon img');
  await expect(gear).toHaveCount(2);
  await expect
    .poll(() =>
      gear.evaluateAll((images) =>
        images.map((img) =>
          img instanceof HTMLImageElement ? img.naturalWidth : 0,
        ),
      ),
    )
    .toEqual([160, 160]);
  await page.keyboard.press('Escape');
  await page.locator('.fury-paused .fury-play').click();
  await runPlaying(page);
  await seekTick(page, 12_000, [[200, 'S']]);
  const end = await furyState(page);
  expect(end.phase).toBe('dead');
  expect(end.tally.lastSpecial?.uses).toBe(1);
  const portrait = page.locator('.fury-portrait');
  await expect(portrait).toBeVisible();
  await expect(portrait).toHaveJSProperty('naturalWidth', 512);
  const report = page.getByRole('region', { name: 'Coroner’s report' });
  await expect(report.getByRole('heading', { name: 'YOU DIED' })).toBeVisible();
  await expect(report.locator('.fury-score small')).toContainText(
    'New record!',
  );
  await expect(report.locator('.fury-cutout')).toHaveAttribute(
    'data-pose',
    'dizzy',
  );
  await expect(report.locator('.fury-paper-act')).toHaveCSS(
    'animation-iteration-count',
    'infinite',
  );
  await expect(report.getByText('B.R.B.', { exact: true })).toBeInViewport();
  await page.getByRole('button', { name: /Again/ }).click();
  await runPlaying(page);
  await seekTick(page, 300);
  expect((await furyState(page)).stop).toBe(4);
  expect(files).toEqual([]);
});

test('a delayed second boss track holds the trip and level five can run from first tap to its final blow offline', async ({
  page,
  context,
}) => {
  const seed = 11;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const resume = { ...createFury({ seed }).checkpoint, stop: 3 };
  const run = recordFury(
    { seed, resume },
    perfectBot,
    (s) => s.stop === 4 && s.phase === 'pick',
  );
  const taps = tapsIn(run);
  await prepare(context, {
    save: { tutorialDone: true, run: resume },
    boot: { seed, hold: true },
  });
  let release: () => void = () => {
    throw new Error('No pending boss song');
  };
  const wait = new Promise<void>((resumeTrack) => {
    release = resumeTrack;
  });
  let hits = 0;
  await page.route(
    (url) => url.pathname === '/audio/boss-act2.mp3',
    async (route) => {
      hits++;
      await wait;
      await route.continue();
    },
  );
  await page.goto('/');
  await startRun(page, 'Keep kicking');
  await seekTick(page, run.end, taps);
  const perks = page.getByRole('region', { name: 'Choose a perk' });
  await expect(perks).toBeVisible();
  const offered = await furyState(page);
  const recorded = run.inputs.find(
    ([, input]) => typeof input === 'object' && 'pick' in input,
  );
  if (!recorded) throw new Error('Missing recorded perk');
  try {
    await perks.locator('button.fury-perk').first().click();
    await expect.poll(() => hits).toBe(1);
    await expect(page.getByText('Sharpening hooves…')).toBeVisible();
    await expect(
      page.getByRole('progressbar', { name: 'Level 5 · Cheese Moon' }),
    ).toHaveAttribute('value', '4');
    const state = await furyState(page);
    expect(state.phase).toBe('travel');
    expect(state.stop).toBe(3);
    expect(await page.evaluate(() => window.__kiln?.run.status.get())).toEqual({
      kind: 'paused',
      reasons: ['loading'],
    });
  } finally {
    release();
  }
  await runPlaying(page);
  await seekTick(page, run.state.levelStep + 12);
  const next = await furyState(page);
  expect(next.stop).toBe(4);
  // Held frames step in pairs. A shop opening on the first tick leaves one more tick before input.
  const selected = await page.evaluate(() =>
    window.__kiln
      ?.log()
      .inputs.find(
        ([, input]) =>
          input !== null && typeof input === 'object' && 'pick' in input,
      ),
  );
  expect(selected).toEqual([offered.step + 1, { pick: 0 }]);
  const delay = offered.step + 1 - recorded[0];
  expect(next.levelStep).toBe(run.state.levelStep + delay);
  const files = arrivals(page);
  await context.setOffline(true);
  await seekTick(
    page,
    run.end + delay - 1,
    taps.map(([tick, input]) => [tick + delay, input]),
  );
  const done = await furyState(page);
  expect(done.phase).toBe('clear');
  expect(done.tally.bosses).toBe(next.tally.bosses + 1);
  expect(hits).toBe(1);
  expect(files).toEqual([]);
});

test('level 20 has the whole laser cast and score cached before the first input and pays one charge offline', async ({
  page,
  context,
}) => {
  const seed = 820;
  const resume = { ...createFury({ seed }).checkpoint, stop: 19 };
  const play = recordFury(
    { seed, resume },
    specialBot,
    (s) =>
      s.meter.special?.id === 'orbital' &&
      s.step - s.meter.special.startTick >= 119,
  );
  const taps: SeekTaps = [];
  for (const [tick, input] of play.inputs)
    if (input === 'L' || input === 'R' || input === 'S')
      taps.push([tick, input]);
  await prepare(context, {
    save: { tutorialDone: true, run: resume },
    boot: { hold: true, seed },
  });
  const files = arrivals(page);
  await page.goto('/');
  await startRun(page, 'Keep kicking');
  expect(files).toEqual(
    expect.arrayContaining([
      '/arcade/cast/skyhook.webp',
      '/audio/peck-it.mp3',
      '/audio/forecast.mp3',
      '/audio/world-cracks.mp3',
      '/audio/shellshock.mp3',
    ]),
  );
  const at = files.length;
  await context.setOffline(true);
  await seekTick(page, play.end, taps);
  const s = await furyState(page);
  expect(s.stop).toBe(19);
  expect(s.meter.special?.id).toBe('orbital');
  expect(s.tally.lastSpecial).toEqual({ atHit: 15, uses: 1 });
  expect(files.slice(at)).toEqual([]);
});
