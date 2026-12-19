import type { Gore } from '../../src/view/gore';
import { test, type Page } from '@playwright/test';
import {
  callFury,
  expect,
  furyState,
  picturesLoaded,
  prepare,
  runPlaying,
  seekTick,
  startRun,
  watch,
} from './fury-fixtures';
import { perfectBot, recordFury } from '../support/fury-bot';
import { noteRenderers } from './fury-probes';

/**
 * Pixi's collector (GCSystem: 60 s idle, checked every 30 s on the host's
 * frame time) frees the GPU copy of every picture a run has not drawn for
 * a minute; a later level must upload them again. Pixi before 8.19 turned
 * a collected picture freed later into a call on a dead renderer
 * (pixijs/pixijs#12038). The page clock jumps the minute, so the soak takes
 * seconds, and the run plays on through the jump as through any hitch.
 */

/** Milliseconds the page clock jumps: past gcMaxUnusedTime and two GC checks. */
const IDLE_MS = 61_000;

/** A player past the tutorial, so Start kicking goes straight to a run. */
const RETURNING = { tutorialDone: true, runs: 3 };

interface Drawn {
  readonly children: readonly Drawn[];
  readonly filters?: readonly { glProgram: unknown }[];
  readonly context?: { destroyed: boolean };
  readonly text?: string;
  readonly parent: unknown;
  readonly visible: boolean;
  readonly destroyed: boolean;
}

/** Hold the old filters and a callout that retires into the label pool before Again. */
function beforeRestart(page: Page) {
  return page.evaluateHandle(() => {
    const filters: { glProgram: unknown }[] = [];
    const labels: Drawn[] = [];
    const contexts: { destroyed: boolean }[] = [];
    const visit = (node: Drawn) => {
      if (node.text === 'WHIFF!') labels.push(node);
      if (node.filters) filters.push(...node.filters);
      if (node.context) contexts.push(node.context);
      node.children.forEach(visit);
    };
    const renderers = Reflect.get(window, '__renderers') as {
      lastObjectRendered: Drawn;
    }[];
    for (const renderer of renderers) visit(renderer.lastObjectRendered);
    return { filters, labels, contexts };
  });
}

test('restarting after a missed kick frees its retired callout and the old scene filters and graphics contexts', async ({
  page,
  context,
}) => {
  await noteRenderers(context);
  await prepare(context, { save: RETURNING, boot: { hold: true, seed: 11 } });
  await page.goto('/');
  await startRun(page);
  await seekTick(page, 6, [[2, 'L']]);
  const old = await beforeRestart(page);
  expect(await old.evaluate(({ filters }) => filters.length)).toBeGreaterThan(
    0,
  );
  expect(await old.evaluate(({ contexts }) => contexts.length)).toBeGreaterThan(
    0,
  );
  await seekTick(page, 120);
  expect(
    await old.evaluate(({ labels }) =>
      labels.map((label) => !label.parent || !label.visible),
    ),
  ).toEqual([true]);
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Start this level over' }).click();
  await runPlaying(page);
  expect(
    await old.evaluate(({ filters, labels, contexts }) => [
      filters.filter((filter) => filter.glProgram !== null).length,
      labels.map((label) => label.destroyed),
      contexts.filter((drawing) => !drawing.destroyed).length,
    ]),
  ).toEqual([0, [true], 0]);
  await old.dispose();
});

type Mark = Gore['stains']['view'];
type Impact = Pick<Mark, 'x' | 'y' | 'rotation' | 'tint' | 'alpha'> & {
  w: number;
  h: number;
};

interface StainDraw {
  readonly container: { children: Mark[]; destroyed: boolean };
  readonly target: Mark['texture'];
  readonly clear: boolean;
}

interface ObservedRenderer {
  readonly runners: {
    prerender: { add(watch: { prerender(draw: StainDraw): void }): void };
  };
  readonly extract: {
    pixels(texture: Mark['texture']): { pixels: Uint8Array };
  };
  render(draw: StainDraw): void;
}

function observeStains() {
  const roots = new Set<StainDraw['container']>();
  const kept = new Set<Mark>();
  const impacts: Impact[] = [];
  let passes = 0;
  let replaying = false;
  Reflect.set(window, '__stainViews', { roots, kept });
  Reflect.set(
    window,
    '__PIXI_RENDERER_INIT__',
    (renderer: ObservedRenderer) => {
      let blank: StainDraw | undefined;
      let paint: StainDraw | undefined;
      renderer.runners.prerender.add({
        prerender({ container, target, clear }) {
          if (replaying || target?.source?.label !== 'gore:stains') return;
          roots.add(container);
          if (clear) {
            blank = { container, target, clear };
            impacts.length = passes = 0;
            return;
          }
          paint = { container, target, clear };
          passes += 1;
          for (const mark of container.children) {
            kept.add(mark);
            if (!mark.visible) continue;
            const { x, y, rotation, tint, alpha, scale } = mark;
            impacts.push({
              x,
              y,
              rotation,
              tint,
              alpha,
              w: scale.x,
              h: scale.y,
            });
          }
        },
      });
      // Repaint this held run one stamp at a time, on the same texture and GPU.
      Reflect.set(window, '__repaint', () => {
        const stamp = paint?.container.children[0];
        if (!blank || !paint || !stamp) throw new Error('No floor paint');
        replaying = true;
        const before = renderer.extract.pixels(paint.target).pixels;
        renderer.render(blank);
        const washed = renderer.extract.pixels(paint.target).pixels;
        for (const mark of kept) mark.visible = mark === stamp;
        for (const { w, h, ...at } of impacts) {
          Object.assign(stamp, at);
          stamp.scale.set(w, h);
          renderer.render({ ...paint });
        }
        const after = renderer.extract.pixels(paint.target).pixels;
        return {
          marks: impacts.length,
          passes,
          painted: before.some((v, i) => v !== washed[i]),
          equal: before.every((v, i) => v === after[i]),
        };
      });
    },
  );
}

test('a kill leaves the same pixels as single stamps and frees both floor views and the pool on exit', async ({
  page,
  context,
}) => {
  await context.addInitScript(observeStains);
  const hit = recordFury({ seed: 11 }, perfectBot, (s) => s.tally.kills >= 3);
  await prepare(context, { save: RETURNING, boot: { hold: true, seed: 11 } });
  await page.goto('/');
  await startRun(page);
  await seekTick(
    page,
    hit.end + 120,
    hit.inputs.flatMap(([tick, action]) =>
      action === 'L' || action === 'R' ? [[tick, action]] : [],
    ),
  );
  const result = await page.evaluate(() => {
    const repaint = Reflect.get(window, '__repaint') as () => {
      marks: number;
      passes: number;
      painted: boolean;
      equal: boolean;
    };
    return repaint();
  });
  expect(result.marks).toBeGreaterThan(result.passes);
  expect(result.painted).toBe(true);
  expect(result.equal).toBe(true);
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Flee to the title' }).click();
  await expect(
    page.getByRole('heading', { name: 'Hind Legs of Fury' }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => {
      const { roots, kept } = Reflect.get(window, '__stainViews') as {
        roots: Set<Drawn>;
        kept: Set<Mark>;
      };
      return [
        [...roots].map((view) => view.destroyed),
        [...kept].filter((mark) => !mark.destroyed).length,
      ];
    }),
  ).toEqual([[true, true], 0]);
});

/**
 * Watches every picture the run on screen has loaded; resolves how to read
 * how many of them Pixi has unloaded since.
 */
async function watchCollector(page: Page) {
  await page.evaluate(() => {
    const art: unknown = Reflect.get(Object(window.__kiln), 'art');
    const loaded: unknown = Reflect.get(Object(art), 'loaded');
    if (!(loaded instanceof Map))
      throw new Error('FuryArt no longer keeps its pictures in loaded');
    const collected = new Set<unknown>();
    Reflect.set(window, '__collected', collected);
    for (const [path, texture] of loaded) {
      const source: unknown = Reflect.get(Object(texture), 'source');
      const once: unknown = Reflect.get(Object(source), 'once');
      if (typeof once !== 'function') throw new Error(`${path} has no source`);
      Reflect.apply(once, source, ['unload', () => collected.add(path)]);
    }
  });
  return () =>
    page.evaluate((): unknown =>
      Reflect.get(Object(Reflect.get(window, '__collected')), 'size'),
    );
}

test('a run whose idle pictures Pixi collected after a minute on the page clock plays on, dies, goes again and draws the next level with no page or console errors', async ({
  page,
  context,
  baseURL,
}) => {
  await page.clock.install();
  const trouble = watch(page, new URL(baseURL ?? '').origin);
  await prepare(context, { save: RETURNING, boot: { hold: true } });
  await page.goto('/');
  await picturesLoaded(page);
  await startRun(page);
  await seekTick(page, 2);
  const collected = await watchCollector(page);
  await callFury(page, 'release');
  await page.clock.fastForward(IDLE_MS);
  await expect.poll(collected).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.__kiln?.run.status.get().kind)).toBe(
    'running',
  );

  const results = page.getByRole('region', { name: 'Results' });
  await expect(results).toBeVisible({ timeout: 45_000 });
  expect((await furyState(page)).phase).toBe('dead');
  await results.getByRole('button', { name: /^Again/ }).click();
  await expect(results).toBeHidden();
  await runPlaying(page);
  await expect
    .poll(async () => (await furyState(page)).step)
    .toBeGreaterThan(4);
  await expect(page.locator('.fury-canvas canvas')).toHaveCount(1);

  expect(trouble.errors).toEqual([]);
  expect(trouble.console).toEqual([]);
  expect(trouble.failed).toEqual([]);
});
