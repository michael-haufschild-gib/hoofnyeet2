import { statSync } from 'node:fs';
import { test, type Page } from '@playwright/test';
import type { AssetLoader } from '../../../../packages/assets/src/index';
import type { RenderHost } from '../../../../packages/render/src/index';
import {
  expect,
  furyState,
  prepare,
  runPlaying,
  seekTick,
  startRun,
} from './fury-fixtures';
import { turnPhone } from './fury-probes';
import { levelSounds } from '../../src/audio/stream';
import { createFury } from '../../src/sim/sim';

/** Lose WebGL mid-fight and make the first repair fail, forcing the host onto a fresh canvas. */
async function replaceCanvas(page: Page) {
  const context = await page.evaluateHandle(async () => {
    const devices = Object(Reflect.get(Object(window.__kiln?.run), 'd'));
    const host: RenderHost = Reflect.get(devices, 'render');
    const lost = host.renderer.gl.getExtension('WEBGL_lose_context');
    if (!lost) throw new Error('WEBGL_lose_context unavailable');
    let attempts = 0;
    host.scope('level').own({
      label: 'recovery probe',
      bytes: () => 0,
      restore: () => {
        if (++attempts === 1) throw new Error('can only rebuild from scratch');
      },
      dispose: () => undefined,
    });
    const previous = host.canvas;
    const notified = new Promise<void>((done) => host.on('lost', done));
    lost.loseContext();
    await notified;
    return { host, previous, lost };
  });
  // The browser only accepts a restore after the task that delivered the loss.
  await context.evaluate(({ host, lost }) => {
    const ready = new Promise<void>((resolve, reject) => {
      host.on('recreated', resolve);
      host.on('failed', () => reject(new Error(String(host.failure))));
    });
    lost.restoreContext();
    return ready;
  });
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
