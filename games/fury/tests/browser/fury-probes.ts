import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BrowserContext, Page } from '@playwright/test';
import {
  type InputLog,
  type Json,
  replay,
  stateHash,
} from '../../../../packages/core/src/index';
import type { RenderHost } from '../../../../packages/render/src/index';
import { type FuryAction, furySim } from '../../src/sim/def';
import type { FuryOptions } from '../../src/sim/fresh';
import { STEP } from '../../src/sim/tuning';
import type { FuryArt } from '../../src/view/art';
import type { Layout } from '../../src/view/stage';
import { perfectBot, recordFury } from '../support/fury-bot';
import { callFury, expect, furyState, seekTick } from './fury-fixtures';

/** Give an in-memory capture a file only for an explicit gallery review. */
export function stillPath(
  gallery: 'parallax' | 'pony' | 'ragdoll' | 'controls',
  project: string,
  name: string,
) {
  if (process.env.FURY_GALLERY !== '1') return;
  const dir = join('output', gallery, project);
  mkdirSync(dir, { recursive: true });
  return join(dir, name + '.png');
}

/** Land three blows on seed 11 and let the last spray settle into the floor texture. */
export async function sprayStrip(page: Page) {
  const hit = recordFury({ seed: 11 }, perfectBot, (s) => s.tally.kills >= 3);
  await seekTick(
    page,
    hit.end + 120,
    hit.inputs.flatMap(([tick, action]) =>
      action === 'L' || action === 'R' ? [[tick, action]] : [],
    ),
  );
}

/** Keeps each renderer on window.__renderers through Pixi's devtools hook. */
export async function noteRenderers(context: BrowserContext) {
  await context.addInitScript(() => {
    const made: unknown[] = [];
    Reflect.set(window, '__renderers', made);
    Reflect.set(window, '__PIXI_RENDERER_INIT__', (renderer: unknown) =>
      made.push(renderer),
    );
  });
}

/** Sim seconds of the level on screen. */
export async function simTime(page: Page) {
  return (await furyState(page)).time;
}

/**
 * How far the run's clock moves while 300 ms pass in the page. A pause may
 * take a frame to reach the run, so callers poll for 0.
 */
export async function simMoved(page: Page) {
  const from = await simTime(page);
  const wall = await page.evaluate(() => performance.now());
  await page.waitForFunction((start) => performance.now() > start + 300, wall, {
    polling: 50,
  });
  return (await simTime(page)) - from;
}

/** Every expected sheet has to be both decoded and resident before advancing the held fight. */
export async function checkStaged(page: Page, sheets: string[]) {
  const pending = await page.evaluate((paths) => {
    const art: FuryArt = Reflect.get(Object(window.__kiln), 'art');
    return paths.filter(
      (path) =>
        !art.ready(path) || !Reflect.get(art.get(path).source, 'residentBytes'),
    );
  }, sheets);
  expect(pending).toEqual([]);
}

/** Every media path the page requests, with its query. */
export function mediaRequests(page: Page) {
  const urls = new Set<string>();
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (/^\/(?:art|arcade|audio|fonts)\//.test(url.pathname))
      urls.add(url.pathname + url.search);
  });
  return urls;
}

/**
 * Requested media without `?v=` and the first 12 hex digits of the file's
 * SHA-256, which a release would serve stale from the browser's cache.
 */
export function unversioned(urls: Iterable<string>) {
  return [...urls].filter((url) => {
    const [path = '', query = ''] = url.split('?');
    const file = join('public', decodeURIComponent(path));
    if (!existsSync(file)) return true;
    const hash = createHash('sha256').update(readFileSync(file)).digest('hex');
    return query !== 'v=' + hash.slice(0, 12);
  });
}

/** In a held run, give native contacts the same deterministic clock as seekTick. */
export async function stampHeldInputs(page: Page) {
  await page.evaluate((step) => {
    function stamp(event: Event) {
      const s: unknown = window.__kiln?.state();
      const tick = Number(Reflect.get(Object(s), 'step'));
      Object.defineProperty(event, 'timeStamp', { value: tick * step * 1000 });
    }
    for (const type of [
      'keydown',
      'keyup',
      'pointerdown',
      'pointermove',
      'pointerup',
      'wheel',
    ])
      window.addEventListener(type, stamp, true);
  }, STEP);
}

/** The actions the level on screen has applied, in order. */
export function applied(page: Page): Promise<Json[]> {
  return page.evaluate(() =>
    (window.__kiln?.log().inputs ?? []).map(([, action]) => action),
  );
}

/** Page ms for each down and each stage submission, with tick, last kick and number of downs seen. */
export type MashTrace = {
  presses: number[];
  samples: number[][];
  stop(): void;
};

/** Alternate A and D on the page clock until the fortieth press, sampling only the main stage. */
export function mashKeys(page: Page) {
  return page.evaluate(async () => {
    const handle = window.__kiln;
    const devices = Object(Reflect.get(Object(handle?.run), 'd'));
    const host: RenderHost = Reflect.get(devices, 'render');
    const { renderer } = host;
    const mash: MashTrace = {
      presses: [],
      samples: [],
      stop: () => renderer.runners.postrender.remove(observer),
    };
    Reflect.set(window, '__mash', mash);
    const sample = () => {
      const s: unknown = handle?.state();
      const kick: unknown = Reflect.get(
        Object(Reflect.get(Object(s), 'pony')),
        'lastKick',
      );
      mash.samples.push([
        performance.now(),
        Number(Reflect.get(Object(s), 'step')),
        Number(Reflect.get(Object(kick), 'at')),
        Number(Reflect.get(Object(kick), 'side')),
        mash.presses.length,
      ]);
    };
    // A zero-delay timer can read an earlier frame after a press, or miss a draw entirely.
    const observer = {
      postrender({
        container,
        target,
      }: {
        container: unknown;
        target: unknown;
      }) {
        if (container === host.stage && target === renderer.view.renderTarget)
          sample();
      },
    };
    renderer.runners.postrender.add(observer);
    for (let press = 0; press < 40; press += 1) {
      const [code, key] = press % 2 === 0 ? ['KeyA', 'a'] : ['KeyD', 'd'];
      mash.presses.push(performance.now());
      window.dispatchEvent(new KeyboardEvent('keydown', { code, key }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code, key }));
      await new Promise((next) => setTimeout(next, 70));
    }
  });
}

/** Verify the live log and recover each alternating swing, including buffered kicks. */
export function recordedSwings(raw: string, hash: string) {
  const log: InputLog<FuryAction, FuryOptions> = JSON.parse(raw);
  expect(log.header.rules).toBe(furySim.rules);
  const checked = replay(furySim, log);
  expect(checked.checks).toEqual(log.checks);
  expect(stateHash(checked.state, furySim.hash)).toBe(hash);
  const swings = checked.events.flatMap(([tick, event]) =>
    event.type === 'kick' || event.type === 'super'
      ? [{ tick, action: event.side === -1 ? 'L' : 'R' }]
      : [],
  );
  expect(swings).toHaveLength(log.inputs.length);
  expect(swings.map(({ action }) => action)).toEqual(
    log.inputs.map(([, action]) => action),
  );
  for (const [i, { tick }] of swings.entries()) {
    expect(tick).toBeGreaterThanOrEqual(Number(log.inputs[i]?.[0]));
    const nextSame = log.inputs[i + 2];
    if (nextSame) expect(tick).toBeLessThan(nextSame[0]);
  }
  return swings;
}

/** How the level on screen maps onto the canvas. */
export async function layoutOf(page: Page) {
  const found = await callFury(page, 'layout');
  if (found === null) return null;
  const layout: Layout = JSON.parse(JSON.stringify(found));
  return layout;
}

/** The canvases in the page, and whether the one drawn on is `marked` (window.__canvas). */
export function canvases(page: Page) {
  return page.evaluate(() => ({
    count: document.querySelectorAll('canvas').length,
    same:
      document.querySelector('.fury-canvas canvas') ===
      Reflect.get(window, '__canvas'),
  }));
}

/**
 * Blocks the page's main thread for `ms`, as a slow phone's hitch does,
 * pressing A a third of the way in and D two thirds in: each key event is
 * made then, so it carries that time stamp, and reaches the page once the
 * block ends, as a press during a hitch does. Resolves the tick the run
 * stood at and the inputs it had dropped when the block began.
 */
export function freezePressing(page: Page, ms: number) {
  return page.evaluate((span) => {
    const handle = window.__kiln;
    const tick = Number(Reflect.get(Object(handle?.state()), 'step'));
    const dropped = handle?.dropped() ?? -1;
    const start = performance.now();
    const keys: KeyboardEvent[] = [];
    let spins = 0;
    for (const [code, key, at] of [
      ['KeyA', 'a', span / 3],
      ['KeyD', 'd', (span * 2) / 3],
    ] as const) {
      while (performance.now() < start + at) spins += 1;
      keys.push(new KeyboardEvent('keydown', { code, key }));
      keys.push(new KeyboardEvent('keyup', { code, key }));
    }
    while (performance.now() < start + span) spins += 1;
    for (const event of keys) window.dispatchEvent(event);
    return { tick, dropped, spins };
  }, ms);
}

/**
 * Seconds the music was ahead of the run at the last running frame, as
 * that frame read it before putting the music back; throws before the
 * level's first running frame, or while no track sounds.
 */
export async function musicDrift(page: Page) {
  const drift: unknown = await callFury(page, 'musicDrift');
  if (typeof drift !== 'number')
    throw new Error('no running frame has compared the music with the run');
  return drift;
}

/** Effects are the sounds under this long; every track runs about 30 s. */
const EFFECT_S = 5;

/**
 * Before any page script: each audio buffer source the page starts is
 * noted on window.__starts with its buffer's length and the state of its
 * context at that moment.
 */
export async function noteStarts(context: BrowserContext) {
  await context.addInitScript(() => {
    const starts: [seconds: number, state: string][] = [];
    Reflect.set(window, '__starts', starts);
    const native: unknown = Reflect.get(
      AudioBufferSourceNode.prototype,
      'start',
    );
    if (typeof native !== 'function') return;
    Object.defineProperty(AudioBufferSourceNode.prototype, 'start', {
      configurable: true,
      value(this: AudioBufferSourceNode, ...rest: unknown[]) {
        starts.push([this.buffer?.duration ?? 0, this.context.state]);
        return Reflect.apply(native, this, rest);
      },
    });
  });
}

/** The state of the context at each effect start noteStarts saw, in order. */
export function effectStarts(page: Page) {
  return page.evaluate((longest) => {
    const starts: unknown = Reflect.get(window, '__starts');
    if (!Array.isArray(starts)) return [];
    return starts.flatMap((start: unknown) =>
      Array.isArray(start) && Number(start[0]) < longest
        ? [String(start[1])]
        : [],
    );
  }, EFFECT_S);
}

/** A trip should retire the track we have left, including its render target. */
export function trackPrints(page: Page) {
  return page.evaluate(() => {
    const run = Object(window.__kiln?.run);
    const devices = Object(Reflect.get(run, 'd'));
    const render = Object(Reflect.get(devices, 'render'));
    const live: string[] = Reflect.apply(Reflect.get(render, 'live'), render, [
      'level',
    ]);
    return live
      .filter((label) => label.includes(':ground:'))
      .map((label) => label.split(':').at(-1));
  });
}

/** Rotate a held portrait run to landscape and let the host lay out the new canvas. */
export async function turnPhone(page: Page) {
  const size = { width: 844, height: 390 };
  await page.setViewportSize(size);
  await expect.poll(() => layoutOf(page)).toMatchObject(size);
  return size;
}

/** Exercise page suspension and restoration without navigating away from a held run. */
export function returnFromHistory(page: Page) {
  return page.evaluate(() => {
    for (const action of ['pagehide', 'pageshow'])
      window.dispatchEvent(
        new PageTransitionEvent(action, { persisted: true }),
      );
  });
}

/** Collect GPU submissions for a fresh canvas as well as the one before recovery. */
export async function fightShaders(
  page: Page,
  watch: 'effects' | 'sky' = 'effects',
) {
  await page.addInitScript((group) => {
    const markers: readonly [string, ...string[]][] =
      group === 'sky'
        ? [
            ['quad', 'uniform float uWorld;'],
            [
              'cards',
              'uniform mediump float uWorld;',
              'uniform float uAspect;',
            ],
          ]
        : [
            ['hat', 'pass-hat-sheen-fragment'],
            ['verdict', 'uniform vec4 uCut;'],
            ['hole', 'uniform vec3 uWell;'],
            ['beam', 'uniform vec4 uArc;'],
            ['fire', 'uniform float uSeed;', 'uniform float uTime;'],
            ['blast', 'uniform sampler2D uVisitor;'],
          ];
    const gl = WebGL2RenderingContext.prototype;
    const source: typeof gl.shaderSource = Reflect.get(gl, 'shaderSource');
    const canvases = new WeakMap<WebGL2RenderingContext, string[]>();
    Reflect.set(window, 'fightPrograms', canvases);
    gl.shaderSource = function (shader, text) {
      let passes = canvases.get(this);
      if (!passes) {
        passes = [];
        canvases.set(this, passes);
      }
      for (const [name, ...signatures] of markers) {
        if (signatures.every((token) => text.includes(token)))
          passes.push(name);
      }
      return source.call(this, shader, text);
    };
  }, watch);
  return () =>
    page.evaluate(() => {
      const env = Reflect.get(Object(window.__kiln?.run), 'd');
      const render: RenderHost = Reflect.get(env, 'render');
      const canvases: WeakMap<WebGLRenderingContext, string[]> = Reflect.get(
        window,
        'fightPrograms',
      );
      return canvases.get(render.renderer.gl)?.slice().sort() ?? [];
    });
}
