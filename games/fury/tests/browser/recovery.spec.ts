import { statSync } from 'node:fs';
import { test, type Page } from '@playwright/test';
import {
  type AssetLoader,
  LOAD_POLICY,
} from '../../../../packages/assets/src/index';
import type {
  GpuScope,
  RenderHost,
} from '../../../../packages/render/src/index';
import {
  expect,
  furyState,
  prepare,
  runPlaying,
  seekTick,
  startRun,
} from './fury-fixtures';
import { sprayStrip, turnPhone, fightShaders } from './fury-probes';
import { levelSounds } from '../../src/audio/stream';
import { createFury } from '../../src/sim/sim';

/** Force a fresh canvas through an owner failure or the visible loss deadline. */
async function replaceCanvas(
  page: Page,
  route: 'restore' | 'deadline' = 'restore',
) {
  const context = await page.evaluateHandle(async () => {
    const devices = Object(Reflect.get(Object(window.__kiln?.run), 'd'));
    const host: RenderHost = Reflect.get(devices, 'render');
    const lost = host.renderer.gl.getExtension('WEBGL_lose_context');
    if (!lost) throw new Error('WEBGL_lose_context unavailable');
    // Firefox can miss its original restore window. Never poison the replacement canvas.
    const previous = host.canvas;
    host.scope('level').own({
      label: 'recovery probe',
      bytes: () => 0,
      restore: () => {
        if (host.canvas === previous)
          throw new Error('can only rebuild from scratch');
      },
      dispose: () => undefined,
    });
    const notified = new Promise<void>((done) => host.on('lost', done));
    lost.loseContext();
    await notified;
    return { host, previous, lost };
  });
  // The browser only accepts a restore after the task that delivered the loss.
  await context.evaluate(({ host, lost }, allowDeadline) => {
    const ready = new Promise<void>((resolve, reject) => {
      host.on('recreated', resolve);
      host.on('failed', () => reject(new Error(String(host.failure))));
    });
    if (!allowDeadline) lost.restoreContext();
    return ready;
  }, route === 'deadline');
  return context;
}

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test('a fight restored onto a new canvas resumes in place and fills the screen after rotation', async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await prepare(context, { boot: { hold: true, seed: 11 } });
  await page.goto('/');
  await startRun(page);
  await seekTick(page, 330);
  const recovered = await replaceCanvas(page);
  const size = { width: 844, height: 390 };
  await page.setViewportSize(size);
  await expect.poll(() => turnPhone(page)).toMatchObject(size);
  await page.getByRole('button', { name: 'Back to the violence' }).click();
  await runPlaying(page);
  expect((await furyState(page)).step).toBe(330);
  await seekTick(page, 342);
  const seen = await recovered.evaluate(({ host, previous }) => {
    const scene = host.stage.children.find((layer) => layer.filterArea);
    return {
      replaced: host.canvas !== previous && !previous.isConnected,
      covers: scene?.filterArea === host.renderer.screen,
      width: Math.round(host.renderer.screen.width),
      height: Math.round(host.renderer.screen.height),
      clear: host.renderer.background.color.toNumber(),
      linked: host.canvas.isConnected && !host.renderer.gl.isContextLost(),
    };
  });
  expect(seen).toEqual({
    ...size,
    covers: true,
    replaced: true,
    linked: true,
    clear: 0x120a12,
  });
  expect((await furyState(page)).step).toBe(342);
  expect(errors).toEqual([]);
});

test('reusing the last blood spray on a replacement canvas paints the clean strip with the same sprites', async ({
  page,
  context,
}) => {
  await prepare(context, {
    save: { tutorialDone: true, runs: 3 },
    boot: { hold: true, seed: 11 },
  });
  await page.goto('/');
  await startRun(page);
  const floor = await page.evaluateHandle(() => {
    const devices = Object(Reflect.get(Object(window.__kiln?.run), 'd'));
    const host: RenderHost = Reflect.get(devices, 'render');
    type Spray = {
      container: RenderHost['stage'];
      target: ReturnType<GpuScope['target']>;
      clear: boolean;
    };
    let paint: Spray | undefined;
    host.renderer.runners.prerender.add({
      prerender({ container, target, clear }: Spray) {
        if (target?.source?.label === 'gore:stains' && !clear)
          paint = { container, target, clear };
      },
    });
    // Changing the number of visible stamps would mask a stale Pixi batch.
    return () => {
      const mark = paint?.container.children.find((child) => child.visible);
      if (!paint || !mark) throw new Error('No blood reached the strip');
      const { target } = paint;
      const { renderer } = host;
      const ink = () =>
        renderer.extract
          .pixels(target)
          .pixels.some((v, i) => i % 4 === 3 && v > 0);
      const washed = !ink();
      mark.position.set(target.width / 2, target.height / 2);
      renderer.render(paint);
      return { washed, painted: ink() };
    };
  });
  await sprayStrip(page);
  const replaced = await replaceCanvas(page);
  expect(await floor.evaluate((redraw) => redraw())).toEqual({
    washed: true,
    painted: true,
  });
  await floor.dispose();
  await replaced.dispose();
});

/** What Fury's loader retains vs the bytes the host charges for pictures between frames. */
function pictureBytes(page: Page) {
  return page.evaluate(() => {
    const devices = Object(Reflect.get(Object(window.__kiln?.run), 'd'));
    const budget = Reflect.get(devices, 'budget') as {
      used(line: 'imageCopies'): number;
      caps: { imageCopies: number };
    };
    const art = Object(Reflect.get(Object(window.__kiln), 'art'));
    const loader: AssetLoader = Reflect.get(art, 'files');
    return {
      bytes: loader.cpuBytesOf('image'),
      sounds: loader.cpuBytesOf('audio'),
      total: loader.cpuBytes,
      charged: budget.used('imageCopies'),
      cap: budget.caps.imageCopies,
    };
  });
}

test('on a phone the opening fight keeps picture copies within 32 MiB through a fresh WebGL context', async ({
  context,
  page,
}) => {
  await prepare(context, { boot: { hold: true, seed: 11 } });
  await page.goto('/');
  await startRun(page);
  await seekTick(page, 180);
  const loaded = await pictureBytes(page);
  expect(loaded.cap).toBe(32 * 1024 * 1024);
  expect(loaded.bytes).toBeLessThanOrEqual(loaded.cap);
  expect(loaded.charged).toBe(loaded.bytes);
  expect(loaded.sounds).toBe(
    levelSounds(createFury({ seed: 11 })).reduce(
      (bytes, id) => bytes + statSync('public/audio/' + id + '.mp3').size,
      0,
    ),
  );
  expect(loaded.total).toBe(loaded.charged + loaded.sounds);
  await replaceCanvas(page);
  expect(await pictureBytes(page)).toEqual(loaded);
});

test('losing the phone canvas during the first six pictures keeps downloads bounded until the saved fight can open', async ({
  context,
  page,
}) => {
  const resume = { ...createFury({ seed: 11 }).checkpoint, stop: 48 };
  const run = createFury({ seed: 11, resume }).checkpoint;
  await prepare(context, {
    boot: { hold: true, seed: 11 },
    save: { tutorialDone: true, runs: 1, run },
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', {
      value: { saveData: true },
    });
  });
  await page.goto('/');
  const play = page.getByRole('button', { name: 'Keep kicking' });
  await play.waitFor();
  const pictures: string[] = [];
  let release = () => {};
  const gate = new Promise<void>((go) => {
    release = go;
  });
  await page.route(
    (url) => /^\/(arcade|art)\/.+\.webp$/.test(url.pathname),
    async (route) => {
      pictures.push(new URL(route.request().url()).pathname);
      await gate;
      await route.continue();
    },
  );
  try {
    await play.click();
    await expect.poll(() => pictures.length).toBe(LOAD_POLICY.parallel);
    const canvas = page.locator('.fury-canvas canvas');
    const lost = await canvas.evaluateHandle(async (node) => {
      if (!(node instanceof HTMLCanvasElement))
        throw new Error('Missing canvas');
      const ext = node.getContext('webgl2')?.getExtension('WEBGL_lose_context');
      if (!ext) throw new Error('WEBGL_lose_context unavailable');
      const notified = new Promise<void>((done) =>
        node.addEventListener('webglcontextlost', () => done(), { once: true }),
      );
      ext.loseContext();
      await notified;
      return ext;
    });
    const received = pictures.map((file) =>
      page.waitForResponse((reply) => new URL(reply.url()).pathname === file),
    );
    release();
    const replies = await Promise.all(received);
    await Promise.all(replies.map((reply) => reply.finished()));
    expect(pictures).toHaveLength(LOAD_POLICY.parallel);
    await lost.evaluate((ext) => ext.restoreContext());
    await runPlaying(page);
    expect((await furyState(page)).checkpoint).toEqual(run);
    expect(pictures.length).toBeGreaterThan(100);
    expect(new Set(pictures).size).toBe(pictures.length);
    const loaded = await pictureBytes(page);
    expect(loaded.charged).toBeLessThanOrEqual(loaded.cap);
    expect(loaded.bytes).toBe(loaded.charged);
  } finally {
    release();
  }
});

test('a turn between two punches retains the painted canvas until the first landscape draw', async ({
  page,
  context,
}) => {
  await prepare(context, { boot: { hold: true, seed: 11 } });
  await page.goto('/');
  await startRun(page);
  await seekTick(page, 330);
  const surface = () =>
    page.locator('.fury-canvas canvas').evaluate((node) => {
      if (!(node instanceof HTMLCanvasElement))
        throw new Error('Missing arena');
      return node.width > node.height ? 'wide' : 'tall';
    });
  expect(await surface()).toBe('tall');
  await turnPhone(page);
  expect(await surface()).toBe('tall');
  expect((await furyState(page)).step).toBe(330);
  await seekTick(page, 331);
  expect(await surface()).toBe('wide');
  expect((await furyState(page)).step).toBe(331);
});

test('weapons on the replacement canvas compile once even when a dead level 200 horse tries again', async ({
  page,
  context,
}) => {
  const seed = 11;
  const run = { ...createFury({ seed }).checkpoint, stop: 199, tries: 1 };
  const passes = await fightShaders(page);
  await prepare(context, {
    save: { tutorialDone: true, runs: 3, run },
    boot: { hold: true, seed },
  });
  await page.goto('/');
  await startRun(page, 'Keep kicking');
  const first = ['beam', 'blast', 'fire', 'hat', 'hole', 'verdict'];
  expect(await passes()).toEqual(first);
  const recovered = await replaceCanvas(page, 'deadline');
  expect(await passes()).toEqual(first);
  await page.getByRole('button', { name: 'Back to the violence' }).click();
  await runPlaying(page);
  await seekTick(page, 12_000);
  expect((await furyState(page)).phase).toBe('dead');
  await page.getByRole('button', { name: /^Again/ }).click();
  await runPlaying(page);
  await seekTick(page, 300);
  expect((await furyState(page)).stop).toBe(199);
  expect(await passes()).toEqual(first);
  const owners = await recovered.evaluate(({ host }) =>
    host
      .live('run')
      .map((entry) => entry.slice(entry.lastIndexOf(':') + 1))
      .filter((label) =>
        ['accretion', 'plasma', 'rocket-flame-shader'].includes(label),
      )
      .sort(),
  );
  expect(owners).toEqual(['accretion', 'plasma', 'rocket-flame-shader']);
  await recovered.dispose();
});
