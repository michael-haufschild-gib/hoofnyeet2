import { expect, test } from '@playwright/test';
import { finishTime } from '../../src/ui/fury-stats';
import { encodeSave } from '../../../../packages/core/src/index';
import { FURY_SAVE, defaultFurySave } from '../../src/save/save';
import { rampage } from '../../src/sim/combat/slay';
import { trickAfter } from '../../src/sim/gear/tricks';
import { createFury } from '../../src/sim/sim';
import { doubleThumbBot, perfectBot, recordFury } from '../support/fury-bot';
import {
  continueSaved,
  furyState,
  runPlaying,
  prepare,
  prepareDoubles,
  seekTick,
  startRun,
  tapsIn,
  thumbViewports,
} from './fury-fixtures';
import {
  applied,
  noteRenderers,
  stampHeldInputs,
  turnPhone,
} from './fury-probes';

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

test('each thumb reaches its lower pad and the lane taps still kick after a turn', async ({
  context,
  page,
  browserName,
}) => {
  await prepareDoubles(context);
  await page.goto('/');
  await startRun(page, 'Keep kicking');
  await stampHeldInputs(page);
  await seekTick(page, 2);
  for (const [i, [x, y]] of (
    [
      [16, 747],
      [378, 820],
      [45, 478],
      [345, 478],
    ] as const
  ).entries()) {
    await page.touchscreen.tap(x, y);
    await seekTick(page, 10 + i * 8);
  }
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
    await seekTick(page, 42);
    await page.touchscreen.tap(310, 652);
  }
  await seekTick(page, 50);
  const tapped = await applied(page);
  expect(tapped.slice(0, 6)).toEqual(['P', 'sDown', 'sUp', 'L', 'R', 'L']);
  if (browserName === 'chromium')
    expect(tapped.slice(6)).toEqual([{ key: 'R', held: 'L' }]);
  else expect(tapped.slice(6)).toEqual(['R']);
  await turnPhone(page);
  await seekTick(page, 52);
  for (const [i, x] of [248, 609, 770, 80].entries()) {
    await page.touchscreen.tap(x, 346);
    await seekTick(page, 60 + i * 8);
  }
  expect((await applied(page)).slice(7)).toEqual([
    'P',
    'sDown',
    'sUp',
    'R',
    'L',
  ]);
});

test('a banked Farm finish opens a playable Candy rush and a thumb can kick the first extra across the empty lane', async ({
  context,
  page,
}) => {
  const seed = 71389;
  const { checkpoint: run } = recordFury(
    { seed },
    perfectBot,
    (s) => s.stop === 1,
  ).state;
  expect(run.rage).toBe(1);
  await prepare(context, { boot: { hold: true, seed } });
  await continueSaved(
    page,
    { ...defaultFurySave(), run, tutorialDone: true },
    524,
  );
  const opening = await furyState(page);
  expect(opening.enemies.map((e) => e.side)).toEqual([1, 1, 1, 1, 1, 1]);
  expect(rampage(opening)).toBe(false);

  await page.touchscreen.tap(345, 478);
  await seekTick(page, 526);
  const first = await furyState(page);
  expect(rampage(first)).toBe(true);
  const extra = first.enemies.find((e) => e.parade);
  expect(extra?.side).toBe(-1);
  expect(extra?.d).toBeCloseTo(560, 5);

  await seekTick(page, 619);
  const before = await furyState(page);
  expect(before.enemies.find((e) => e.uid === extra?.uid)?.d).toBeCloseTo(
    102,
    0,
  );
  await page.touchscreen.tap(45, 478);
  await seekTick(page, 620);
  const hit = await furyState(page);
  expect(hit.tally.hits - before.tally.hits).toBe(1);
  expect(hit.tally.kills - before.tally.kills).toBe(1);
  expect(hit.enemies.map((e) => e.uid)).not.toContain(extra?.uid);
  expect(hit.tally.hurts - run.tally.hurts).toBe(0);
});

for (const [seed, tricks, hits, step] of [
  [11, 0, 36, 1935],
  [12, 1, 35, 1861],
  [13, 0, 40, 2266],
] as const) {
  test(`a level 25 two-thumb mash on seed ${seed} earns eight seconds of Rampage despite more misses than Perfect kicks`, async ({
    context,
    page,
  }) => {
    const start = { ...createFury({ seed }).checkpoint, stop: 23 };
    const { checkpoint: resume } = recordFury(
      { seed, resume: start },
      doubleThumbBot,
      (s) => s.stop === 24,
    ).state;
    expect(resume.stop).toBe(24);
    expect(resume.rage).toBeGreaterThan(0);
    const run = recordFury(
      { seed, resume },
      doubleThumbBot,
      (s) => rampage(s) || s.phase === 'clear',
    );
    await prepare(context, { boot: { hold: true, seed } });
    const data = { ...defaultFurySave(), tutorialDone: true, run: resume };
    await context.addInitScript(
      ([key, value]) => localStorage.setItem(key, value),
      [FURY_SAVE.key, encodeSave(FURY_SAVE, data)] as const,
    );
    await page.goto('/');
    await startRun(page, 'Keep kicking');
    await seekTick(page, run.end, tapsIn(run));
    const s = await furyState(page);
    expect(s.stop).toBe(24);
    expect(s.phase).toBe('wave');
    expect(s.checkpoint.rage).toBe(resume.rage);
    expect(s.tally.whiffs - resume.tally.whiffs).toBeGreaterThan(
      s.tally.perfects - resume.tally.perfects,
    );
    expect([s.step, s.tally.hits - resume.tally.hits]).toEqual([step, hits]);
    expect(s.tally.tricks - resume.tally.tricks).toBe(tricks);
    expect(s.meter.until - s.time).toBeCloseTo(8, 5);
    expect(s.meter.rage).toBe(0);
  });
}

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
  await seekTick(page, run.end, tapsIn(run));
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

test('a full coroner report keeps Again and Title in reach through a turn and restores level, score and gear', async ({
  context,
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const run = createFury({ seed: 11, perks: ['long', 'discount'] }).checkpoint;
  run.stop = 24;
  run.tally = {
    ...run.tally,
    score: 98_880_548,
    bestCombo: 1_654,
    bosses: 23,
    kills: 2_441,
    style: 56,
    deaths: 68,
    tricks: 78,
  };
  await prepare(context, {
    save: { tutorialDone: true, run, best: 99_123_456 },
    boot: { hold: true },
  });
  await page.goto('/');
  await startRun(page, 'Keep kicking');
  const perks = [...run.perks, 'fridge', 'sheepish', 'frog'];
  expect((await furyState(page)).perks).toEqual(perks);
  await seekTick(page, 4_500);
  const report = page.getByRole('region', { name: 'Results' });
  const findings = report.getByRole('region', { name: 'Coroner’s report' });
  const again = report.getByRole('button', { name: /^Again/ });
  const title = report.getByRole('button', { name: 'Title' });
  await expect(again).toBeFocused();
  await expect(findings.getByText(/Killed by /)).toBeVisible();
  await expect(findings.getByRole('listitem')).toHaveCount(4);
  await expect(findings).toContainText('99,123,456');
  const elapsed = (await furyState(page)).step;
  const clocks = findings.locator('.fury-splits');
  await expect(clocks.locator('dt')).toHaveText(['Level', 'Run since update']);
  await expect(clocks.locator('dd')).toHaveText([
    finishTime(elapsed),
    finishTime(elapsed),
  ]);
  await expect(again).toHaveAccessibleDescription(/^YOU DIED Killed by /);
  await expect(findings).not.toContainText('New record!');
  const casket = findings.locator('.fury-casket');
  const body = casket.locator('.fury-cutout');
  await expect(body).toHaveAttribute('data-pose', 'doughnut');
  expect(
    await casket.evaluate((box) => box.getAnimations({ subtree: true }).length),
  ).toBe(0);
  await expect(casket.getByText('B.R.B.', { exact: true })).toBeInViewport();
  for (const size of thumbViewports) {
    await page.setViewportSize(size);
    await expect(again).toBeInViewport({ ratio: 1 });
    await expect(title).toBeInViewport({ ratio: 1 });
    await expect(casket).toBeInViewport({ ratio: 1 });
    await expect(clocks).toBeInViewport({ ratio: 1 });
    await expect(
      findings.getByRole('heading', { name: 'YOU DIED' }),
    ).toBeInViewport({ ratio: 1 });
    await expect
      .poll(() =>
        report.evaluate((el) => [
          el.scrollWidth - el.clientWidth,
          el.scrollHeight - el.clientHeight,
        ]),
      )
      .toEqual([0, 0]);
  }
  await page.setViewportSize({ width: 280, height: 320 });
  await expect(again).toBeInViewport({ ratio: 1 });
  await expect(title).toBeInViewport({ ratio: 1 });
  await again.press('End');
  await expect
    .poll(() => report.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);
  await page.setViewportSize({ width: 320, height: 568 });
  await again.tap();
  await runPlaying(page);
  const retry = await furyState(page);
  expect(retry.stop).toBe(run.stop);
  expect(retry.perks).toEqual(perks);
  expect(retry.tally.score).toBe(run.tally.score);
  await seekTick(page, 4_500);
  await expect(body).toHaveAttribute('data-pose', 'dizzy');
  const total = finishTime(elapsed + (await furyState(page)).step);
  await expect(clocks.locator('dd')).toHaveText([total, total]);
  await title.tap();
  await expect(
    page.getByRole('button', { name: /Keep kicking.*level 25/ }),
  ).toBeVisible();
});
