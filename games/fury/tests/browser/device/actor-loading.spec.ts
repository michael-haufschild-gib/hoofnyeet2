import { test, type Page } from '@playwright/test';
import type { RenderHost } from '../../../../../packages/render/src/index';
import type { FuryArt } from '../../../src/view/art';
import { checkStaged, mediaRequests } from '../fury-probes';
import { decodeSave } from '../../../../../packages/core/src/index';
import { FURY_SAVE } from '../../../src/save/save';
import { PHASE_TIME, STEP } from '../../../src/sim/tuning';
import { recordFury, perfectBot } from '../../support/fury-bot';
import {
  continueFifth,
  FIFTH_LEVEL,
  prepare,
  startRun,
  continueToTray,
  expect,
  furyState,
  runPlaying,
  seekTick,
  storedFury,
  tapsIn,
} from '../fury-fixtures';

const ROADSHOW = /\/assets\/roadshow-[\w-]+\.js(?:\?|$)/;
const COMPANY = /\/assets\/company-[\w-]+\.js(?:\?|$)/;
const SCENERY = /\/assets\/attractions-[\w-]+\.js(?:\?|$)/;
const YARD = /\/assets\/stage-[\w-]+\.js(?:\?|$)/;
const COURT = /\/assets\/show-[\w-]+\.js(?:\?|$)/;

async function banked(page: Page) {
  const text = await storedFury(page);
  const { value } = decodeSave(FURY_SAVE, () => text);
  if (!value.run) throw new Error('Missing purchase');
  return value.run;
}

async function leaveFarm(page: Page) {
  const requests: string[] = [];
  page.on('request', (request) => {
    if (
      [COMPANY, SCENERY, ROADSHOW, YARD, COURT].some((pattern) =>
        pattern.test(request.url()),
      )
    )
      requests.push(request.url());
  });
  await continueToTray(page, 0);
  await expect(
    page.getByRole('region', { name: 'Choose a perk' }),
  ).toBeVisible();
  expect(requests).toEqual([]);
  await page.locator('button.fury-perk').first().click();
}

test('three lost actors on the first crossing wait for each other, keep one purchase and play through Candy offline', async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    window.addEventListener('vite:preloadError', () =>
      Reflect.set(window, 'roadFailure', true),
    );
  });
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const actors: string[] = [];
  await page.route(COMPANY, async (route) => {
    actors.push('boss');
    if (actors.length <= 3) {
      await gate;
      return route.abort('failed');
    }
    return route.continue();
  });
  await page.route(SCENERY, (route) => {
    actors.push('scenery');
    return actors.length <= 3 ? route.abort('failed') : route.continue();
  });
  await page.route(ROADSHOW, (route) => {
    actors.push('players');
    return actors.length <= 3 ? route.abort('failed') : route.continue();
  });
  const retry = page.getByRole('button', { name: 'Try again', exact: true });
  try {
    await leaveFarm(page);
    await page.waitForFunction(() => Reflect.get(window, 'roadFailure'));
    await expect.poll(() => actors.length).toBe(3);
    await expect(retry).toHaveCount(0);
    expect((await furyState(page)).phase).toBe('travel');
  } finally {
    release();
  }
  await expect(retry).toBeFocused();
  const resume = await banked(page);
  expect(resume.stop).toBe(1);
  await page.keyboard.press('Enter');
  await runPlaying(page);
  expect(actors.sort()).toEqual([
    'boss',
    'boss',
    'players',
    'players',
    'scenery',
    'scenery',
  ]);
  expect(await banked(page)).toEqual(resume);
  const waiting = await furyState(page);
  const start = Math.round((waiting.since + PHASE_TIME.travel) / STEP);
  const files: string[] = [];
  page.on('request', (r) => files.push(r.url()));
  await context.setOffline(true);
  const run = recordFury(
    { seed: resume.seed, resume },
    perfectBot,
    (s) => s.phase === 'pick',
  );
  await seekTick(
    page,
    start + run.end - 1,
    tapsIn(run).map(([tick, input]) => [tick + start, input]),
  );
  const end = await furyState(page);
  expect([end.stop, end.phase, end.tally.bosses]).toEqual([
    1,
    'clear',
    run.state.tally.bosses,
  ]);
  expect(files).toEqual([]);
  expect(errors).toEqual([]);
});

for (const [stop, actor, name] of [
  [0, ROADSHOW, 'touring puppets'],
  [14, YARD, 'garage'],
  [17, COURT, 'first POWER medal'],
] as const) {
  test(`a missing ${name} can be retried twice on its first crossing without replacing the player’s choice`, async ({
    page,
  }) => {
    const attempts: string[] = [];
    let available = false;
    await page.route(actor, (route) => {
      attempts.push(route.request().url());
      return available ? route.continue() : route.abort('failed');
    });
    await continueToTray(page, stop);
    expect(attempts).toEqual([]);
    await page.locator('button.fury-perk').first().click();
    const retry = page.getByRole('button', {
      name: 'Try again',
      exact: true,
    });
    await expect(retry).toBeFocused();
    const next = await banked(page);
    expect(next.stop).toBe(stop + 1);
    await retry.click();
    await expect.poll(() => attempts.length).toBe(2);
    await expect(retry).toBeFocused();
    expect((await furyState(page)).phase).toBe('travel');
    expect(await banked(page)).toEqual(next);
    available = true;
    await retry.click();
    await runPlaying(page);
    const waiting = await furyState(page);
    const start = Math.round((waiting.since + PHASE_TIME.travel) / STEP);
    await seekTick(page, start + 6);
    const opened = await furyState(page);
    expect([opened.stop, opened.phase]).toEqual([
      stop + 1,
      stop === 14 ? 'demolition' : 'intro',
    ]);
    expect(opened.perks).toEqual(next.perks);
    expect(new Set(attempts).size).toBe(3);
  });
}

// Reclaim the exact source Pixi can collect while the player studies the result.
// Keep a second page live to distinguish a restoration from a second preparation.
async function collectShoe(page: Page) {
  const requests = mediaRequests(page);
  const proof = await page.evaluateHandle(() => {
    const art: FuryArt = Reflect.get(Object(window.__kiln), 'art');
    const shoe = art.get('/arcade/cast/sacred-shoe.webp').source;
    const coat = art.get('/arcade/cast/bonebroth.webp').source;
    const original = shoe.resource;
    const transfers = { shoe: 0, coat: 0 };
    const initial = [shoe, coat].map((source) =>
      Boolean(Reflect.get(source, 'residentBytes')),
    );
    const env = Reflect.get(Object(window.__kiln?.run), 'd');
    const host: RenderHost = Reflect.get(env, 'render');
    const { gl } = host.renderer;
    const upload = gl.texImage2D.bind(gl);
    Reflect.set(gl, 'texImage2D', (...args: unknown[]) => {
      if (args.at(-1) === original) transfers.shoe++;
      if (args.at(-1) === coat.resource) transfers.coat++;
      Reflect.apply(upload, gl, args);
    });
    shoe.unload();
    return () => ({ initial, transfers, same: shoe.resource === original });
  });
  return async () => {
    const report = await proof.evaluate((read) => read());
    await proof.dispose();
    expect(report.initial).toEqual([true, true]);
    expect(report.same).toBe(true);
    expect(
      [...requests].filter((path) => /sacred-shoe|bonebroth/.test(path)),
    ).toEqual([]);
    expect(report.transfers).toEqual({ shoe: 1, coat: 0 });
  };
}

const desktop = test.extend({
  viewport: { width: 1366, height: 768 },
  hasTouch: false,
  deviceScaleFactor: 1,
});

async function pickAndTravel(page: Page, endTick: number) {
  await page.locator('button.fury-perk').first().click();
  await runPlaying(page);
  await seekTick(page, endTick + 12);
  expect((await furyState(page)).phase).toBe('travel');
}

desktop(
  'a desktop checkpoint stages equipped beans and frogs before the first discharge',
  async ({ page }) => {
    await prepare(page.context(), {
      save: {
        tutorialDone: true,
        run: { ...FIFTH_LEVEL, perks: ['beans', 'frog'] },
      },
      boot: { hold: true },
    });
    await page.goto('/');
    await startRun(page, 'Keep kicking');
    expect((await furyState(page)).perks).toEqual(['beans', 'frog']);
    await checkStaged(page, [
      '/art/sprites/bean-propulsion-cloud.webp',
      '/arcade/weather.webp',
    ]);
  },
);

desktop(
  'the desktop crossing into level 15 stages the wheel and Buttercup reactions before the first draw',
  async ({ page }) => {
    const run = await continueToTray(page, 13);
    await pickAndTravel(page, run.end);
    await checkStaged(page, [
      '/arcade/scenery/coffin-wheel.webp',
      '/arcade/bandwagon.webp',
      '/arcade/faces.webp',
      '/arcade/reactions.webp',
      '/art/sprites/wing-left.webp',
      '/art/sprites/skeletal-hind-leg.webp',
      '/art/sprites/crown.webp',
      '/art/costumes/sausage-crown.webp',
    ]);
  },
);

desktop(
  'Again after desktop texture collection stages the retained trophy once under the retry countdown offline',
  async ({ page, context }) => {
    await continueFifth(page);
    await seekTick(page, 4500);
    expect((await furyState(page)).phase).toBe('dead');
    await context.setOffline(true);
    const check = await collectShoe(page);
    await page.getByRole('button', { name: /^Again/ }).click();
    await runPlaying(page);
    await seekTick(page, 2);
    expect((await furyState(page)).stop).toBe(4);
    await check();
  },
);

desktop(
  'a desktop perk pick after collection binds the trophy before leaving the farm without sending the same coat twice',
  async ({ page }) => {
    const run = await continueToTray(page, 0);
    const check = await collectShoe(page);
    await pickAndTravel(page, run.end);
    await check();
  },
);
