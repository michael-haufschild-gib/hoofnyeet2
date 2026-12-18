import { expect, test } from '@playwright/test';
import { rampage } from '../../src/sim/combat/slay';
import { trickAfter } from '../../src/sim/gear/tricks';
import { perfectBot, recordFury } from '../support/fury-bot';
import { prepare, seekTick, startRun, type SeekTaps } from './fury-fixtures';
import { applied, noteRenderers, turnPhone } from './fury-probes';

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

test('either thumb hits the full width special and the lane taps still kick after a turn', async ({
  context,
  page,
  browserName,
}) => {
  await prepare(context, {
    save: { tutorialDone: true },
    boot: { hold: true, seed: 11 },
  });
  await page.goto('/');
  await startRun(page);
  await seekTick(page, 2);
  await page.touchscreen.tap(16, 747);
  await page.touchscreen.tap(378, 820);
  await page.touchscreen.tap(45, 478);
  await page.touchscreen.tap(345, 478);
  if (browserName === 'chromium') {
    const cdp = await context.newCDPSession(page);
    const left = { x: 80, y: 652, id: 1 };
    const right = { x: 310, y: 652, id: 2 };
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [left],
    });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [left, right],
    });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await cdp.detach();
  } else {
    await page.touchscreen.tap(80, 652);
    await page.touchscreen.tap(310, 652);
  }
  await seekTick(page, 4);
  expect(await applied(page)).toEqual(['S', 'S', 'L', 'R', 'L', 'R']);
  await turnPhone(page);
  await seekTick(page, 6);
  await page.touchscreen.tap(422, 346);
  await page.touchscreen.tap(770, 346);
  await page.touchscreen.tap(80, 346);
  await seekTick(page, 8);
  expect((await applied(page)).slice(6)).toEqual(['S', 'R', 'L']);
});

interface Painted {
  text?: string;
  visible: boolean;
  children: Painted[];
  getBounds(): { left: number; right: number };
}

test('two clean kicks cue JACKHAMMER with an ink arrow over the same thumb without measuring a fallback font', async ({
  context,
  page,
}) => {
  const seed = 11;
  const run = recordFury(
    { seed },
    perfectBot,
    (s) => !rampage(s) && trickAfter(s.tape, -1) === 'jackhammer',
    3800,
  );
  const taps: SeekTaps = [];
  for (const [tick, action] of run.inputs)
    if (action === 'L' || action === 'R') taps.push([tick, action]);
  await prepare(context, {
    save: { tutorialDone: true },
    boot: { hold: true, seed },
  });
  await noteRenderers(context);
  await context.addInitScript(() => {
    const fallback: string[] = [];
    Reflect.set(window, '__fallback', fallback);
    const watch = (prototype: CanvasText) => {
      const native = Reflect.get(prototype, 'measureText');
      prototype.measureText = function (word) {
        if (/[◀▶]/u.test(word)) fallback.push(word);
        return native.call(this, word);
      };
    };
    watch(CanvasRenderingContext2D.prototype);
    if (typeof OffscreenCanvasRenderingContext2D !== 'undefined')
      watch(OffscreenCanvasRenderingContext2D.prototype);
  });
  await page.goto('/');
  await startRun(page);
  await seekTick(page, run.end, taps);
  const result = await page.evaluate(() => {
    const hosts = Reflect.get(window, '__renderers') as {
      lastObjectRendered: Painted;
    }[];
    const left: number[] = [];
    const visit = (node: Painted) => {
      if (!node.visible) return;
      const word = node.children.find(
        (c) => c.visible && c.text === 'JACKHAMMER',
      );
      if (word) {
        const bounds = word.getBounds();
        for (const c of node.children) {
          if (!c.visible || c === word) continue;
          const mark = c.getBounds();
          if (
            mark.left > 0 &&
            mark.right <= bounds.left &&
            bounds.right <= innerWidth / 2
          )
            left.push(mark.right - mark.left);
        }
      }
      node.children.forEach(visit);
    };
    for (const host of hosts) visit(host.lastObjectRendered);
    return { fallback: Reflect.get(window, '__fallback'), left };
  });
  expect(result.fallback).toEqual([]);
  expect(result.left).toHaveLength(1);
  expect(result.left[0]).toBeGreaterThan(7);
});
