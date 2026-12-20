import { expect, test, type Locator, type Page } from '@playwright/test';
import { FOOTWORK } from '../../../src/sim/footwork';
import { titleBook } from '../fury-fixtures';

test.use({ hasTouch: true, viewport: { width: 320, height: 568 } });

function button(floor: Locator, name: string) {
  return floor.getByRole('button', { name, exact: true });
}

async function rehearsal(page: Page, pair = false) {
  await (await titleBook(page)).tap();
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
  await expect(button(floor, 'Reset')).toBeFocused();
  return floor;
}

// The held page has no animation frames. A stray tap beyond the pair
// window confirms the last SPECIAL without starting the next move.
async function earnWithSpecialHeld(floor: Locator) {
  await floor.evaluate((target) => {
    const start = performance.now() - 600;
    for (const [i, code] of [
      'KeyA',
      'KeyA',
      'KeyS',
      'KeyW',
      'KeyD',
    ].entries()) {
      for (const type of ['keydown', 'keyup']) {
        if (code === 'KeyW' && type === 'keyup') continue;
        const event = new KeyboardEvent(type, { bubbles: true, code });
        Object.defineProperty(event, 'timeStamp', { value: start + 150 * i });
        target.dispatchEvent(event);
      }
    }
  });
  await expect(button(floor, 'Skip')).toBeFocused();
}

test('a fresh touch interrupts the earned show and immediately counts after a miss or Replay', async ({
  page,
}) => {
  const floor = await rehearsal(page);
  const hoof = button(floor, 'HOOF');
  const first = floor.locator('.fury-steps i').first();
  const target = await hoof.boundingBox();
  await earnWithSpecialHeld(floor);
  await expect(hoof).toBeInViewport({ ratio: 1 });
  const during = await hoof.boundingBox();
  if (!target || !during) throw new Error('The HOOF pad disappeared');
  expect(during.x).toBeCloseTo(target.x, 0);
  expect(during.y).toBeCloseTo(target.y, 0);
  await button(floor, 'YEET').tap();
  await expect(button(floor, 'Skip')).toBeVisible();
  await hoof.tap();
  await expect(first).toHaveText('HOOF');
  await page.keyboard.up('w');
  await expect(floor.locator('[data-result="next"]')).toBeVisible();
  await button(floor, 'Reset').tap();
  await button(floor, 'SPECIAL').tap();
  await expect(button(floor, 'Retry')).toBeVisible();
  await expect(floor.locator('.fury-score-key')).toContainText('HOOF');
  await button(floor, 'YEET').tap();
  await expect(first).toHaveText('SPECIAL');
  await hoof.tap();
  await expect(first).toHaveText('HOOF');
  await button(floor, 'Reset').tap();
  await earnWithSpecialHeld(floor);
  await button(floor, 'Skip').tap();
  await page.keyboard.up('w');
  await expect(button(floor, 'Practice again')).toBeVisible();
  await button(floor, 'Replay').tap();
  await expect(button(floor, 'Skip')).toBeFocused();
  await page.keyboard.down('a');
  await page.keyboard.down('a');
  await expect(first).toHaveText('HOOF');
  await expect(floor.locator('.fury-steps i').nth(1)).toBeEmpty();
  await page.keyboard.up('a');
});

test('a mistaken held thumb cannot steal the first pair of a fresh attempt', async ({
  page,
}) => {
  const floor = await rehearsal(page, true);
  await expect(floor.locator('.fury-score-key')).toContainText('350 ms');
  await expect(floor.locator('.fury-score-key')).toContainText('33 ms');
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
