import { test, type Page } from '@playwright/test';
import { createFury } from '../../src/sim/sim';
import { expect, prepare, seekTick, startRun } from './fury-fixtures';
import { layoutOf, noteRenderers, turnPhone } from './fury-probes';

interface Label {
  text?: string;
  visible: boolean;
  style?: { fontSize: number };
  children: Label[];
  getBounds(): { left: number; right: number };
}

/** Read the rolling number from the score's painted positions, including repeated digits. */
function scoreReadout(page: Page) {
  return page.evaluate(() => {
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
    const marks = digits.map((digit) => {
      const { left, right } = digit.getBounds();
      return { text: digit.text, left, right };
    });
    marks.sort((a, b) => a.left - b.left);
    return {
      score: marks.map((m) => m.text).join(''),
      width:
        Math.max(...marks.map((m) => m.right)) -
        Math.min(...marks.map((m) => m.left)),
      ink,
    };
  });
}

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });

test('a seven-digit score rolls through repeated figures on a phone, fits after a turn and paints each glyph once', async ({
  page,
  context,
}) => {
  const seed = 11;
  const state = createFury({ seed });
  const tally = { ...state.tally, score: 1_111_110 };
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
  const first = await scoreReadout(page);
  expect(first.score).toBe('222,222');
  await seekTick(page, 4);
  expect((await scoreReadout(page)).score).toBe('400,000');
  await seekTick(page, 64);
  const settled = await scoreReadout(page);
  expect(settled.score).toBe('1,110,230');
  expect([...settled.ink].sort()).toEqual(',0123456789'.split(''));
  await turnPhone(page);
  await seekTick(page, 116);
  const wide = await scoreReadout(page);
  const layout = await layoutOf(page);
  expect(wide.score).toBe('1,111,110');
  expect(wide.width).toBeLessThanOrEqual(
    (layout?.board.scoreSpace ?? 0) + 0.01,
  );
  expect(wide.ink).toEqual(settled.ink);
});
