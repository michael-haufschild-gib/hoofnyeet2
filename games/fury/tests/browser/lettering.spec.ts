import { test, type Page } from '@playwright/test';
import { createFury } from '../../src/sim/sim';
import { perfectBot, recordFury } from '../support/fury-bot';
import {
  expect,
  prepare,
  runPlaying,
  seekTick,
  startRun,
  type SeekTaps,
} from './fury-fixtures';
import { layoutOf, noteRenderers, turnPhone } from './fury-probes';

interface Label {
  text?: string;
  visible: boolean;
  x: number;
  y: number;
  context?: unknown;
  style?: { fontFamily: string; fontSize: number };
  children: Label[];
  parent: Label;
  getBounds(): { left: number; right: number };
}

/** Each counter is a run of shared bitmap glyphs, with a separate die-struck coin. */
async function readout(page: Page) {
  const layout = await layoutOf(page);
  if (!layout) throw new Error('Missing HUD layout');
  return page.evaluate((board) => {
    const renderers = Reflect.get(window, '__renderers') as {
      lastObjectRendered: Label;
    }[];
    const ink: string[] = Reflect.get(window, '__scoreInk');
    const digits: Label[] = [];
    const visit = (node: Label) => {
      if (!node.visible) return;
      if (
        node.style?.fontFamily === 'Ringside' &&
        node.style.fontSize === 44 &&
        node.text
      )
        digits.push(node);
      node.children.forEach(visit);
    };
    for (const renderer of renderers) visit(renderer.lastObjectRendered);
    const row = (x: number) => {
      const figures = digits.find((node) => node.x === x);
      if (!figures) return { text: '', left: 0, right: 0, width: 0 };
      const { left, right } = figures.getBounds();
      return { text: figures.text, left, right, width: right - left };
    };
    const cash = digits.find((node) => node.x === board.beforePause);
    const coin = cash?.parent.children.find(
      (c) =>
        c.visible &&
        c.context &&
        c.y === cash.y &&
        c.x < cash.x &&
        c.x > board.beforePause - board.head,
    );
    if (!coin) throw new Error('Missing horseshoe beside the coin count');
    const { left, right } = coin.getBounds();
    return {
      score: row(board.scoreX),
      combo: row(board.comboX),
      coins: row(board.beforePause),
      stamp: { left, right },
      board,
      ink,
    };
  }, layout.board);
}

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });

test('a phone shares repeated figures across rolling score, coins and combo through a turn and a restart and paints each digit once', async ({
  page,
  context,
}) => {
  const seed = 11;
  const state = createFury({ seed });
  const tally = { ...state.tally, score: 1_111_110, coins: 111_111 };
  const run = { ...state.checkpoint, tally, stop: 1 };
  await prepare(context, {
    save: { run, tutorialDone: true },
    boot: { seed, hold: true },
  });
  await noteRenderers(context);
  await context.addInitScript(() => {
    const ink: string[] = [];
    Reflect.set(window, '__scoreInk', ink);
    const watch = (prototype: CanvasText) => {
      const paint: unknown = Reflect.get(prototype, 'fillText');
      if (typeof paint !== 'function')
        throw new Error('Missing canvas lettering');
      prototype.fillText = function (...args) {
        const font = Reflect.get(this, 'font');
        if (font.includes('68px') && /^[\d,]+$/.test(args[0]))
          ink.push(args[0]);
        Reflect.apply(paint, this, args);
      };
    };
    watch(CanvasRenderingContext2D.prototype);
    if (typeof OffscreenCanvasRenderingContext2D !== 'undefined')
      watch(OffscreenCanvasRenderingContext2D.prototype);
  });
  await page.goto('/');
  await startRun(page, 'Keep kicking');
  await seekTick(page, 2);
  const first = await readout(page);
  expect(first.score.text).toBe('1,111,110');
  expect(first.coins.text).toBe('111111');
  expect(first.stamp.right - first.stamp.left).toBeGreaterThan(6);
  expect(first.stamp.right).toBeLessThan(first.coins.left);
  expect(first.coins.right).toBeCloseTo(first.board.beforePause);
  expect(first.combo.text).toBe('');
  await seekTick(page, 64);
  const settled = await readout(page);
  expect(settled.score.text).toBe(first.score.text);
  expect([...settled.ink].sort()).toEqual(',0123456789'.split(''));
  await turnPhone(page);
  await seekTick(page, 116);
  const wide = await readout(page);
  expect(wide.score.text).toBe('1,111,110');
  expect(wide.score.width).toBeLessThanOrEqual(wide.board.scoreSpace + 0.01);
  expect(wide.ink).toEqual(settled.ink);

  const play = recordFury(
    { seed, resume: run, tutorial: false },
    perfectBot,
    (s) => s.tally.combo >= 11 || s.phase === 'pick',
  );
  const taps: SeekTaps = [];
  for (const [at, action] of play.inputs)
    if (action === 'L' || action === 'R') taps.push([at, action]);
  const hit = taps[0]?.[0];
  if (!hit) throw new Error('Missing first scoring kick');
  await seekTick(page, hit, taps);
  expect((await readout(page)).score.text).toBe('1,111,133');
  await seekTick(page, hit + 2);
  expect((await readout(page)).score.text).toBe('1,111,174');
  await seekTick(page, play.end, taps);
  const hot = await readout(page);
  expect(hot.combo.text).toBe('11×');
  expect(hot.combo.width).toBeLessThanOrEqual(hot.board.comboSpace + 0.01);
  expect(hot.coins.text).toBe(String(play.state.tally.coins));
  expect(hot.stamp.right).toBeLessThan(hot.coins.left);
  expect(hot.coins.right).toBeCloseTo(hot.board.beforePause);
  expect(hot.coins.right - hot.stamp.left).toBeLessThanOrEqual(
    hot.board.head + 0.01,
  );
  expect(hot.ink).toEqual(settled.ink);

  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Start this level over' }).click();
  await runPlaying(page);
  await seekTick(page, 116);
  const restart = await readout(page);
  expect(restart.score.text).toBe(wide.score.text);
  expect(restart.coins.text).toBe(wide.coins.text);
  expect(restart.ink).toEqual(settled.ink);
});
