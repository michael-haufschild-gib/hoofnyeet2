import { expect, test, type Page } from '@playwright/test';
import { rampage } from '../../src/sim/combat/slay';
import { trickAfter } from '../../src/sim/gear/tricks';
import { createFury } from '../../src/sim/sim';
import type { Checkpoint } from '../../src/sim/types/types';
import { perfectBot, recordFury, type Recording } from '../support/fury-bot';
import {
  furyState,
  runPlaying,
  prepare,
  seekTick,
  startRun,
  type SeekTaps,
} from './fury-fixtures';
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

function tapsIn(recording: Recording) {
  const taps: SeekTaps = [];
  for (const [tick, action] of recording.inputs)
    if (action === 'L' || action === 'R') taps.push([tick, action]);
  return taps;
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

const windows = [
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
  { width: 800, height: 450 },
  { width: 390, height: 844 },
  { width: 568, height: 320 },
  { width: 320, height: 568 },
];

test('a full coroner report keeps Again and Title in reach through a turn and restores level, score and gear', async ({
  context,
  page,
}) => {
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
  for (const size of windows) {
    await page.setViewportSize(size);
    await expect(again).toBeInViewport({ ratio: 1 });
    await expect(title).toBeInViewport({ ratio: 1 });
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
  await title.tap();
  await expect(
    page.getByRole('button', { name: /Keep kicking.*level 25/ }),
  ).toBeVisible();
});

async function prizeBooth(page: Page, run: Checkpoint) {
  const recording = recordFury(
    { seed: run.seed, resume: run },
    perfectBot,
    (s) => s.phase === 'pick',
    5000,
  );
  await prepare(page.context(), {
    save: { run, tutorialDone: true },
    boot: { hold: true },
  });
  await page.goto('/');
  await startRun(page, 'Keep kicking');
  await seekTick(page, recording.end, tapsIn(recording));
  const prizes = page.getByRole('region', { name: 'Choose a perk' });
  return { prizes, coins: recording.state.tally.coins };
}

async function checkTickets(page: Page) {
  const prizes = page.getByRole('region', { name: 'Choose a perk' });
  const buttons = await prizes.getByRole('button').all();
  for (const size of windows) {
    await page.setViewportSize(size);
    for (const button of buttons)
      await expect(button).toBeInViewport({ ratio: 1 });
  }
}

test('a four choice ticket shows the wallet through a paid bribe, then banks the tapped machine or perk', async ({
  page,
}) => {
  const seed = 11;
  const run = createFury({ seed, perks: ['discount'] }).checkpoint;
  run.stop = 1;
  run.tally.coins = 57;
  const { prizes, coins } = await prizeBooth(page, run);
  const options = prizes.locator('button.fury-perk');
  const bribe = prizes.getByRole('button', { name: /Bribe the corpse/ });
  await expect(options).toHaveCount(4);
  await expect(prizes.getByRole('status')).toContainText(
    'You have ' + coins + ' coins',
  );
  await checkTickets(page);
  await bribe.tap();
  const changed = await furyState(page);
  expect(changed.tally.coins).toBe(coins - 10);
  expect(changed.offer).toHaveLength(4);
  await expect(prizes.getByRole('status')).toContainText(
    'You have ' + (coins - 10) + ' coins',
  );
  await expect(bribe).toContainText('20');
  await options.last().tap();
  const travel = await furyState(page);
  expect(travel.phase).toBe('travel');
  expect(travel.perks).toEqual(['discount', changed.offer[3]]);
});

test('the first three Farm prizes play their own demos, stay readable with motion off and bank the chosen frog', async ({
  page,
  context,
}) => {
  const seed = 37108;
  const play = recordFury(
    { seed },
    perfectBot,
    (s) => s.phase === 'pick',
    5000,
  );
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await prepare(context, {
    save: { tutorialDone: true },
    boot: { hold: true, seed },
  });
  await page.goto('/');
  await startRun(page);
  await seekTick(page, play.end, tapsIn(play));
  const prizes = page.getByRole('region', { name: 'Choose a perk' });
  const acts = prizes.locator('.fury-demo');
  await expect(acts).toHaveCount(3);
  await expect(prizes.locator('strong')).toHaveText([
    'Bowling Shoes',
    'Rubber Bones',
    'Plague of Frogs',
  ]);
  const moving = () =>
    acts.evaluateAll((reels) =>
      reels
        .filter((reel) =>
          reel
            .getAnimations({ subtree: true })
            .some(
              (action) => action.effect?.getTiming().iterations === Infinity,
            ),
        )
        .map((reel) => reel.getAttribute('data-act')),
    );
  await expect.poll(moving).toEqual(['pinball', 'rubber', 'frog']);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(moving).toEqual([]);
  await checkTickets(page);
  await prizes.getByRole('button', { name: /Plague of Frogs/ }).tap();
  const travel = await furyState(page);
  expect(travel.phase).toBe('travel');
  expect(travel.perks).toEqual(['frog']);
});

for (const mk of [2, 3]) {
  test(`a Guard Goose MK${mk} ticket shows the exact recharge change then upgrades the existing goose in place`, async ({
    page,
  }) => {
    const seed = 17;
    const run = createFury({
      seed,
      perks: mk === 2 ? ['honk'] : ['honk', 'honk'],
    }).checkpoint;
    run.stop = 1;
    const { prizes } = await prizeBooth(page, run);
    const goose = prizes.getByRole('button', {
      name: /Upgrade Guard Goose MK/,
    });
    await expect(goose).toContainText('Guard Goose MK' + mk);
    await expect(goose).toContainText(
      mk === 2 ? '24 → 18 beats' : '18 → 12 beats',
    );
    for (const size of windows) {
      await page.setViewportSize(size);
      await expect(goose).toBeInViewport({ ratio: 1 });
      expect(
        await goose.evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBeLessThanOrEqual(1);
    }
    await goose.tap();
    const travel = await furyState(page);
    expect(travel.phase).toBe('travel');
    const guards = travel.gadgets.filter((g) => g.id === 'honk');
    expect(guards).toHaveLength(1);
    expect(guards[0]?.level).toBe(mk);
  });
}
