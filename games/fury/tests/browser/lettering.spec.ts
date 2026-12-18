import { test, type Page } from '@playwright/test';
import { createFury } from '../../src/sim/sim';
import { perfectBot, recordFury } from '../support/fury-bot';
import {
  expect,
  prepare,
  seekTick,
  startRun,
  type SeekTaps,
} from './fury-fixtures';
import { layoutOf, noteRenderers, turnPhone } from './fury-probes';

interface Label {
  text?: string;
  visible: boolean;
  style?: { fontSize: number };
  children: Label[];
  parent: { x: number };
  getBounds(): { left: number; right: number };
}

/** Read each counter in painted order, including repeated digits. */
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
      if (node.style?.fontSize === 44 && node.text) digits.push(node);
      node.children.forEach(visit);
    };
    for (const renderer of renderers) visit(renderer.lastObjectRendered);
    const row = (x: number) => {
      const marks = digits
        .filter((digit) => digit.parent.x === x)
        .map((digit) => {
          const { left, right } = digit.getBounds();
          return { text: digit.text, left, right };
        });
      marks.sort((a, b) => a.left - b.left);
      const left = Math.min(...marks.map((m) => m.left));
      const right = Math.max(...marks.map((m) => m.right));
      return {
        text: marks.map((m) => m.text).join(''),
        width: marks.length ? right - left : 0,
        right,
      };
    };
    return {
      score: row(board.scoreX),
      combo: row(board.comboX),
      coins: row(board.beforePause),
      board,
      ink,
    };
  }, layout.board);
}

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });

test('a phone shares repeated figures across rolling score, coins and combo through a turn and paints each digit once', async ({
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
    const paint: unknown = Reflect.get(
      CanvasRenderingContext2D.prototype,
      'fillText',
    );
    if (typeof paint !== 'function')
      throw new Error('Missing canvas lettering');
    CanvasRenderingContext2D.prototype.fillText = function (...args) {
      if (this.font.includes('44px') && /^[\d,]+$/.test(args[0]))
        ink.push(args[0]);
      Reflect.apply(paint, this, args);
    };
  });
  await page.goto('/');
  await startRun(page, 'Keep kicking');
  await seekTick(page, 2);
  const first = await readout(page);
  expect(first.score.text).toBe('222,222');
  expect(first.coins.text).toBe('● 111111');
  expect(first.coins.right).toBeCloseTo(first.board.beforePause);
  expect(first.combo.text).toBe('');
  await seekTick(page, 4);
  expect((await readout(page)).score.text).toBe('400,000');
  await seekTick(page, 64);
  const settled = await readout(page);
  expect(settled.score.text).toBe('1,110,230');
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
  await seekTick(page, play.end, taps);
  const hot = await readout(page);
  expect(hot.combo.text).toBe('11×');
  expect(hot.combo.width).toBeLessThanOrEqual(hot.board.comboSpace + 0.01);
  expect(hot.coins.text).toBe('● ' + play.state.tally.coins);
  expect(hot.coins.right).toBeCloseTo(hot.board.beforePause);
  expect(hot.coins.width).toBeLessThanOrEqual(hot.board.head + 0.01);
  expect(hot.ink).toEqual(settled.ink);
});
