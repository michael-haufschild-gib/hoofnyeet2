import { expect, test, type Locator, type Page } from '@playwright/test';
import { FOOTWORK } from '../../../src/sim/footwork';
import { createFury } from '../../../src/sim/sim';
import { prepare, titleBook } from '../fury-fixtures';

test.use({ hasTouch: true, viewport: { width: 320, height: 568 } });

function button(floor: Locator, name: string) {
  return floor.getByRole('button', { name, exact: true });
}

async function rehearsal(page: Page, pair = false, live = false) {
  if (live) {
    const run = { ...createFury({ seed: 11 }).checkpoint, stop: 196 };
    await prepare(page.context(), {
      save: { run, tutorialDone: true },
      boot: { seed: 11 },
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'Moves', exact: true }).tap();
  } else await (await titleBook(page)).tap();
  const book = page.getByRole('dialog', { name: 'Moves' });
  if (pair) {
    const index = FOOTWORK.findIndex((move) => move.notes[0]?.key === 'RP');
    if (index < 0) throw new Error('Missing two-thumb opener');
    await button(book, 'All 50').tap();
    const list = book.getByRole('list', { name: 'All moves' });
    await list.getByRole('button').nth(index).tap();
  }
  await button(book, 'Practice').tap();
  const floor = page.getByRole('dialog', { name: 'Practice' });
  await expect(floor.getByRole('heading')).toBeFocused();
  return floor;
}

// The held page has no animation frames. A stray tap beyond the pair
// window confirms the last SPECIAL without starting the next move.
async function earnWithSpecialHeld(floor: Locator) {
  const page = floor.page();
  for (const key of ['a', 'a', 's']) {
    await page.clock.runFor(150);
    await page.keyboard.press(key);
  }
  await page.clock.runFor(150);
  await page.keyboard.down('w');
  await page.clock.runFor(150);
  await page.keyboard.press('d');
  await expect(floor.locator('.fury-practice-window')).toHaveAttribute(
    'data-playing',
    'true',
  );
  await expect(floor.getByRole('heading')).toBeFocused();
}

test('a fresh touch interrupts the earned show and immediately counts after a miss with SPECIAL held', async ({
  page,
}) => {
  await page.clock.install();
  const floor = await rehearsal(page);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  const tap = async (pad: Locator, gap = 85) => {
    await page.clock.runFor(gap);
    await pad.tap();
  };
  const hoof = button(floor, 'HOOF');
  const first = floor.locator('.fury-steps i').first();
  const target = await hoof.boundingBox();
  await earnWithSpecialHeld(floor);
  await expect(hoof).toBeInViewport({ ratio: 1 });
  const during = await hoof.boundingBox();
  if (!target || !during) throw new Error('The HOOF pad disappeared');
  expect(during.x).toBeCloseTo(target.x, 0);
  expect(during.y).toBeCloseTo(target.y, 0);
  await tap(button(floor, 'YEET'));
  await expect(floor.locator('.fury-practice-window')).toHaveAttribute(
    'data-playing',
    'true',
  );
  await tap(hoof);
  await expect(first).toHaveText('HOOF');
  await page.keyboard.up('w');
  await expect(floor.locator('[data-result="next"]')).toBeVisible();
  await expect(floor.locator('[aria-current="step"] small')).toHaveText('2');
  await tap(button(floor, 'SPECIAL'), 350);
  await expect(floor.locator('[data-result="wrong"]')).toContainText(
    'Box 2 · Use HOOF.',
  );
  await tap(button(floor, 'YEET'));
  await expect(floor.locator('[data-mark="miss"] i')).toHaveText('SPECIAL');
  await tap(hoof);
  await tap(button(floor, 'SPECIAL'), 351);
  await expect(floor.locator('[data-result="late"]')).toContainText(
    'Box 2 · HOOF too late.',
  );
  await tap(hoof);
  await expect(first).toHaveText('HOOF');
  await tap(button(floor, 'YEET'));
  await expect(floor.locator('[data-result="wrong"]')).toBeVisible();
  await earnWithSpecialHeld(floor);
  await page.keyboard.up('w');
  await page.clock.runFor(85);
  await page.keyboard.down('a');
  await page.clock.runFor(85);
  await page.keyboard.down('a');
  await expect(first).toHaveText('HOOF');
  await expect(floor.locator('.fury-steps i')).toHaveCount(1);
  await expect(floor.locator('[aria-current="step"] small')).toHaveText('2');
  await page.keyboard.up('a');
  await page.clock.resume();
});

test('a mistaken held thumb cannot steal the first pair of a fresh attempt', async ({
  page,
}) => {
  const floor = await rehearsal(page, true);
  await expect(floor.locator('.fury-receipt')).toContainText('350 ms');
  await expect(floor.locator('.fury-receipt')).toContainText('33 ms');
  await floor.locator('.fury-drums').evaluate((pads) => {
    const start = performance.now();
    const held = pads.querySelector('button[data-kick="L"]');
    if (!held) throw new Error('Missing HOOF pad');
    for (const [i, key] of ['L', 'R', 'P'].entries()) {
      const pad = pads.querySelector('button[data-kick="' + key + '"]');
      if (!pad) throw new Error('Missing practice pad');
      if (key === 'P')
        held.dispatchEvent(
          new PointerEvent('pointercancel', {
            bubbles: true,
            pointerType: 'touch',
            pointerId: 1,
          }),
        );
      for (const type of ['pointerdown', 'pointerup']) {
        if (key === 'L' && type === 'pointerup') continue;
        const event = new PointerEvent(type, {
          bubbles: true,
          button: 0,
          pointerType: 'touch',
          pointerId: i + 1,
        });
        Object.defineProperty(event, 'timeStamp', { value: start + i * 20 });
        pad.dispatchEvent(event);
      }
    }
  });
  const opener = floor.locator('.fury-steps li').first();
  await expect(opener).toHaveAttribute('data-mark', 'done');
  await expect(opener.locator('i')).toHaveText('YEET POWER');
  await expect(floor.locator('[data-result="next"]')).toBeVisible();
});
// Send the two pointer streams through actual hit targets. The final SPECIAL
// must settle without an extra press, on an unheld platform frame.
async function throwPair(floor: Locator, reverse: boolean) {
  await floor.locator('.fury-drums').evaluate((root, flip) => {
    const start = performance.now() - 1000;
    const words = ['RP', 'L', 'R', 'P', 'R', 'LR', 'P', 'S'];
    for (const [i, word] of words.entries()) {
      const keys = word.split('');
      if (flip) keys.reverse();
      for (const type of ['pointerdown', 'pointerup']) {
        for (const [j, key] of keys.entries()) {
          const pad = root.querySelector('button[data-kick="' + key + '"]');
          if (!pad) throw new Error('Missing ' + key);
          const { x, y, width, height } = pad.getBoundingClientRect();
          const clientX = x + width / 2,
            clientY = y + height / 2;
          const target = document.elementFromPoint(clientX, clientY);
          if (!target || !pad.contains(target))
            throw new Error('Obscured ' + key);
          const event = new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            button: 0,
            clientX,
            clientY,
            pointerType: 'touch',
            pointerId: key === 'P' || key === 'L' ? 1 : 2,
          });
          Object.defineProperty(event, 'timeStamp', {
            value: start + i * 126 + j * 28 + (type === 'pointerup' ? 42 : 0),
          });
          target.dispatchEvent(event);
        }
      }
    }
  }, reverse);
}

test('two thumbs can repeat a paired opener during the show, after it and after a timeout without leaving the same practice ring', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 480 });
  const floor = await rehearsal(page, true, true);
  const status = floor.locator('.fury-receipt');
  const active = floor.locator('.fury-drums [data-cue]');
  const stage = floor.locator('.fury-practice-window');
  await expect(active).toHaveText(['POWER', 'YEET']);
  await button(floor, 'YEET').tap();
  await expect(status).toHaveAttribute('data-result', 'late');
  await expect(status).toContainText('Press both within 33 ms.');
  await throwPair(floor, false);
  await expect(stage).toHaveAttribute('data-playing', 'true');
  await expect(status).toContainText('Nailed it!');
  await throwPair(floor, true);
  await expect(floor.locator('[data-mark="done"]')).toHaveCount(8);
  await expect(floor.locator('.fury-steps i').first()).toHaveText('POWER YEET');
  await expect(stage).toHaveAttribute('data-playing', 'true');
  await page.setViewportSize({ width: 568, height: 320 });
  const title = floor.getByRole('heading');
  const pose = await stage.boundingBox();
  await expect(stage).not.toHaveAttribute('data-playing', 'true');
  await expect(status).toContainText('Nailed it!');
  await expect(title).toBeFocused();
  expect(await stage.boundingBox()).toEqual(pose);
  await throwPair(floor, false);
  await expect(stage).toHaveAttribute('data-playing', 'true');
  await expect(floor.locator('.fury-steps i').first()).toHaveText('YEET POWER');
  await expect(status).toContainText('Nailed it!');
  await expect(active).toHaveText(['POWER', 'YEET']);
  await expect(title).toBeFocused();
});
test('restoring the same ring keeps a won result without replaying the act or consuming its next opener', async ({
  page,
}) => {
  const floor = await rehearsal(page, true, true);
  const stage = floor.locator('.fury-practice-window');
  await throwPair(floor, false);
  await expect(stage).toHaveAttribute('data-playing', 'true');
  await expect(stage).not.toHaveAttribute('data-playing', 'true');
  const art: string[] = [];
  page.on('request', (request) => {
    if (/\.(webp|mp3)$/.test(new URL(request.url()).pathname))
      art.push(request.url());
  });
  const lost = await floor.locator('canvas').evaluateHandle((canvas) => {
    if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Missing ring');
    const extension = canvas
      .getContext('webgl2')
      ?.getExtension('WEBGL_lose_context');
    if (!extension) throw new Error('WEBGL_lose_context unavailable');
    extension.loseContext();
    return extension;
  });
  await expect(floor.locator('.fury-practice-doors')).toBeVisible();
  await lost.evaluate((extension) => extension.restoreContext());
  await expect(stage).toBeVisible();
  await expect(floor.locator('[data-result="complete"]')).toContainText(
    'Nailed it!',
  );
  expect(await stage.getAttribute('data-playing')).toBe('false');
  await throwPair(floor, true);
  await expect(stage).toHaveAttribute('data-playing', 'true');
  await expect(floor.locator('.fury-steps i').first()).toHaveText('POWER YEET');
  expect(art).toEqual([]);
});
