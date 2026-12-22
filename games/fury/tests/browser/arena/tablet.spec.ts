import type { RenderHost } from '../../../../../packages/render/src/index';
import type { MemoryBudget } from '../../../../../packages/core/src/index';
import type { FuryArt } from '../../../src/view/art';
import { KNOCKOUT_CUES } from '../../../src/content/finish';
import { PONY_BITS } from '../../../src/view/pictures';
import { LOOT_ART } from '../../../src/view/gear/loot';
import { type Page, test as browser } from '@playwright/test';
import { perfectBot, recordFury, type Recording } from '../../support/fury-bot';
import { createFury } from '../../../src/sim/sim';
import {
  expect,
  furyState,
  prepare,
  runPlaying,
  seekTick,
  tapsIn,
  continueToTray,
  startRun,
} from '../fury-fixtures';

import { checkStaged, mediaRequests, fightShaders } from '../fury-probes';

const test = browser.extend({
  viewport: { width: 1280, height: 800 },
  hasTouch: true,
  deviceScaleFactor: 2,
});

test('level 64 releases the unused Carnival cast on departure, keeps its wheel through the blend and settles offline', async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const scenery = () =>
    page.evaluate(() => {
      const art: FuryArt = Reflect.get(Object(window.__kiln), 'art');
      const env = Reflect.get(Object(window.__kiln?.run), 'd');
      const budget: MemoryBudget = Reflect.get(env, 'budget');
      return {
        sky: art.ready('/arcade/places/place-15.webp'),
        wheel: art.ready('/arcade/scenery/coffin-wheel.webp'),
        cast: art.ready('/arcade/cast/boardwalk.webp'),
        destination: art.ready('/arcade/places/place-16.webp'),
        imageBytes: budget.used('imageCopies'),
        gpuBytes: budget.used('gpu'),
        cap: budget.caps.gpu,
      };
    });
  const run = await continueToTray(page, 62);
  expect(await scenery()).toMatchObject({
    sky: true,
    wheel: true,
    cast: true,
    destination: false,
  });
  await page.locator('button.fury-perk').first().click();
  await runPlaying(page);
  const files = mediaRequests(page);
  await context.setOffline(true);
  await seekTick(page, run.end + 110);
  const travel = await scenery();
  expect((await furyState(page)).phase).toBe('travel');
  expect(travel).toMatchObject({
    sky: true,
    wheel: true,
    cast: false,
    destination: true,
  });
  await seekTick(page, run.end + 240);
  const fade = await scenery();
  expect(fade).toMatchObject({
    sky: true,
    wheel: true,
    cast: false,
    destination: true,
  });
  for (const memory of [travel, fade]) {
    expect(memory.cap).toBe(160 * 1024 * 1024);
    expect(memory.imageBytes).toBeLessThanOrEqual(32 * 1024 * 1024);
    expect(memory.gpuBytes).toBeLessThanOrEqual(memory.cap);
  }
  await seekTick(page, run.end + 360);
  expect((await furyState(page)).stop).toBe(63);
  expect(await scenery()).toMatchObject({
    sky: false,
    wheel: false,
    cast: false,
    destination: true,
  });
  expect([...files]).toEqual([]);
  expect(errors).toEqual([]);
});

async function openStop(page: Page, stop: number, tries = 0) {
  const seed = 11;
  const resume = { ...createFury({ seed }).checkpoint, stop, tries };
  await prepare(page.context(), {
    save: { tutorialDone: true, runs: 3, run: resume },
    boot: { seed, hold: true },
  });
  await page.goto('/');
  await startRun(page, 'Keep kicking');
  return { seed, resume };
}

async function approachBlast(page: Page) {
  const options = await openStop(page, 66);
  const shot = recordFury(
    options,
    perfectBot,
    (s) =>
      (s.meter.sweep.side === 0 && s.meter.sweep.until > s.time) ||
      s.phase === 'pick',
  );
  expect(shot.state.phase).toBe('wave');
  const taps = tapsIn(shot);
  await seekTick(page, shot.end - 2, taps);
  const targets = await page.evaluateHandle(() => {
    const env = Reflect.get(Object(window.__kiln?.run), 'd');
    const render: RenderHost = Reflect.get(env, 'render');
    const gl = render.renderer.gl;
    const images = new Set<WebGLTexture>();
    const upload = gl.texImage2D.bind(gl);
    Reflect.set(gl, 'texImage2D', (...args: unknown[]) => {
      Reflect.apply(upload, gl, args);
      if (args[8] !== null || args[1] !== 0) return;
      if (
        Number(args[3]) < gl.drawingBufferWidth ||
        Number(args[4]) < gl.drawingBufferHeight
      )
        return;
      images.add(gl.getParameter(gl.TEXTURE_BINDING_2D));
    });
    return () => ({
      allocated: images.size,
      resident: [...images].filter((target) => gl.isTexture(target)).length,
    });
  });
  return { targets, end: shot.end, taps };
}

test('a level 67 tablet detonation reuses one full-screen surface and releases it when the paper closes', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 1366 });
  const { targets, end, taps } = await approachBlast(page);
  await seekTick(page, end + 108, taps);
  expect(await targets.evaluate((read) => read())).toEqual({
    allocated: 1,
    resident: 1,
  });
  await seekTick(page, end + 190);
  expect(await targets.evaluate((read) => read())).toEqual({
    allocated: 1,
    resident: 0,
  });
  await targets.dispose();
});

async function playOffline(page: Page, shot: Recording) {
  const files = mediaRequests(page);
  await page.context().setOffline(true);
  await seekTick(page, shot.end, tapsIn(shot));
  return files;
}

const desktop = browser.extend({
  viewport: { width: 1280, height: 768 },
  hasTouch: false,
  deviceScaleFactor: 2,
});
desktop(
  'a level 67 desktop detonation keeps the live backdrop and retains its one extra target for the next blast',
  async ({ page }) => {
    const { targets, end, taps } = await approachBlast(page);
    await seekTick(page, end + 108, taps);
    const live = await targets.evaluate((read) => read());
    await seekTick(page, end + 190);
    const closed = await targets.evaluate((read) => read());
    expect([live, closed]).toEqual([
      { allocated: 1, resident: 1 },
      { allocated: 1, resident: 1 },
    ]);
    await targets.dispose();
  },
);

async function desktopSheets(page: Page, stop: number, sheets: string[]) {
  const options = await openStop(page, stop);
  await checkStaged(page, sheets);
  const probes = await page.evaluateHandle((chosen) => {
    const art: FuryArt = Reflect.get(Object(window.__kiln), 'art');
    const env = Reflect.get(Object(window.__kiln?.run), 'd');
    const render: RenderHost = Reflect.get(env, 'render');
    const budget: MemoryBudget = Reflect.get(env, 'budget');
    const watched = new Map<unknown, string>();
    for (const path of chosen) watched.set(art.get(path).source.resource, path);
    const gl = render.renderer.gl;
    const upload = gl.texImage2D.bind(gl);
    const transferred: string[] = [];
    Reflect.set(gl, 'texImage2D', (...args: unknown[]) => {
      const path = watched.get(args.at(-1));
      if (path) transferred.push(path);
      Reflect.apply(upload, gl, args);
    });
    return () => ({
      transferred,
      gpu: budget.used('gpu'),
      cap: budget.caps.gpu,
    });
  }, sheets);
  // The perk tray reserves the following level. Count through the last award on this one.
  const shot = recordFury(
    options,
    perfectBot,
    (s) => s.phase === 'clear' && s.time - s.since >= KNOCKOUT_CUES.hat,
  );
  const files = await playOffline(page, shot);
  expect((await furyState(page)).phase).toBe('clear');
  const report = await probes.evaluate((read) => read());
  await probes.dispose();
  expect(report.cap).toBe(384 * 1024 * 1024);
  expect(report.gpu).toBeLessThanOrEqual(report.cap);
  expect(report.transferred).toEqual([]);
  expect([...files]).toEqual([]);
}

desktop(
  'level 34 stages the desktop cast, first hits and special moves before the first kick with no repeat uploads',
  async ({ page }) => {
    await desktopSheets(page, 33, [
      '/arcade/cast/big-top.webp',
      '/arcade/cast/belters.webp',
      '/arcade/cast/bravo.webp',
      '/arcade/post/opera.webp',
      '/arcade/acts/forceps.webp',
      '/arcade/acts/granny.webp',
      '/art/carnage/brain.webp',
      '/art/carnage/heart.webp',
      '/art/carnage/sausage.webp',
      '/art/carnage/skin.webp',
      '/art/sprites/bone.webp',
      '/art/sprites/teeth.webp',
      '/art/carnage/tooth.webp',
      '/art/sprites/eye.webp',
      '/arcade/stunts.webp',
      '/arcade/encores.webp',
      '/arcade/kit-surgery.webp',
      '/art/carnage/nuclear-cloud.webp',
      ...[0, 1, 2, 3].map((i) => '/arcade/lodger-' + i + '.webp'),
    ]);
  },
);

desktop(
  'level 37 stages its cast, two bosses and the prize fountain for offline play without a second upload',
  async ({ page }) => {
    await desktopSheets(page, 36, [
      ...LOOT_ART,
      '/art/sprites/grave.webp',
      ...PONY_BITS.map((bit) => '/art/sprites/' + bit.name + '.webp'),
      '/arcade/stomp-hearse.webp',
      '/art/sprites/ghost-head.webp',
      '/arcade/birdbrain.webp',
      '/arcade/broadside.webp',
      '/arcade/crew.webp',
      '/arcade/acts/organ-cart.webp',
      '/arcade/acts/cuckoo.webp',
      '/arcade/kit-clock.webp',
      '/arcade/acts/baler.webp',
      '/arcade/gnashers.webp',
      '/art/sprites/piano.webp',
      '/art/sprites/ufo.webp',
    ]);
  },
);

test('level 200 compiles the black hole, plasma, burning cast and nuclear tear before a single kick', async ({
  page,
}) => {
  const passes = await fightShaders(page);
  const options = await openStop(page, 199, 1);
  const ready = await passes();
  // Keep the player offline through the sixth AUTO. The boss can delay the laser.
  const shot = recordFury(
    options,
    perfectBot,
    (s) =>
      s.phase === 'clear' ||
      (s.step >= 4000 && s.meter.used >= 6 && s.time >= s.meter.sweep.until),
  );
  const files = await playOffline(page, shot);
  const state = await furyState(page);
  expect(state.meter.used).toBe(6);
  expect([state.phase, state.meter.weapon]).toEqual(['boss', 'ufo']);
  expect([...files]).toEqual([]);
  expect(await passes()).toEqual([
    'beam',
    'blast',
    'fire',
    'hat',
    'hole',
    'verdict',
  ]);
  expect(ready).toEqual(['beam', 'blast', 'fire', 'hat', 'hole', 'verdict']);
});

test('the farm prelinks the knockout and hat glint before play and waits until the first journey for the black hole', async ({
  page,
}) => {
  const passes = await fightShaders(page);
  const seed = 11;
  const run = recordFury({ seed }, perfectBot, (s) => s.phase === 'pick', 5000);
  await prepare(page.context(), {
    save: { tutorialDone: true },
    boot: { seed, hold: true },
  });
  await page.goto('/');
  await startRun(page);
  expect(await passes()).toEqual(['hat', 'verdict']);
  await seekTick(page, run.end, tapsIn(run));
  expect((await furyState(page)).phase).toBe('pick');
  expect(await passes()).toEqual(['hat', 'verdict']);
  await page.locator('button.fury-perk').first().click();
  await runPlaying(page);
  await seekTick(page, run.end + 110);
  expect((await furyState(page)).phase).toBe('travel');
  expect(await passes()).toContain('hole');
  await seekTick(page, run.end + 340);
  const after = await passes();
  expect(after.filter((name) => name === 'hat')).toEqual(['hat']);
  expect(after.filter((name) => name === 'hole')).toEqual(['hole']);
  expect(after.filter((name) => name === 'verdict')).toEqual(['verdict']);
  expect(after).not.toContain('blast');
});

async function checkSkyTravel(page: Page, stop: 5 | 23) {
  const read = await fightShaders(page, 'sky');
  const run = await continueToTray(page, stop);
  const first = await read();
  expect([...new Set(first)]).toEqual([stop === 5 ? 'quad' : 'cards']);
  await page.locator('button.fury-perk').first().click();
  await runPlaying(page);
  await seekTick(page, run.end + 28);
  expect((await furyState(page)).phase).toBe('travel');
  expect(await read()).toEqual(first);
  await seekTick(page, run.end + 90);
  expect((await furyState(page)).phase).toBe('travel');
  const ready = await read();
  expect([...new Set(ready)]).toEqual(['cards', 'quad']);
  await seekTick(page, run.end + 350);
  expect(await read()).toEqual(ready);
  return (await furyState(page)).stop;
}

test('the first tour sky links on the ride from level 6 to 7 before the destination is visible', async ({
  page,
}) => {
  expect(await checkSkyTravel(page, 5)).toBe(6);
});

test('the first classic sky links on the ride from level 24 to 25 before the destination is visible', async ({
  page,
}) => {
  expect(await checkSkyTravel(page, 23)).toBe(24);
});
