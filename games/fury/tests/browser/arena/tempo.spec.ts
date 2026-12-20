import { test, expect, type Locator } from '@playwright/test';
import { FOOTWORK } from '../../../src/sim/footwork';
import { createFury } from '../../../src/sim/sim';
import {
  pauseForMoves,
  furyState,
  prepare,
  storedFury,
} from '../fury-fixtures';
import { mountStandardPad, sampleFramePad } from './controller';

function button(root: Locator, name: string) {
  return root.getByRole('button', { name, exact: true });
}

async function fits(floor: Locator) {
  const tools = floor.getByRole('button');
  await expect(tools).toHaveCount(5);
  for (const tool of await tools.all()) {
    await expect(tool).toBeInViewport({ ratio: 1 });
    const box = await tool.boundingBox();
    if (!box) throw new Error('Practice tool missing');
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  }
  await expect(floor.locator('.fury-drums .fury-pad-only')).toHaveText([
    'LB / L1',
    'LT / L2',
    'A / ✕',
    'RB / R1',
  ]);
  await expect(
    floor.locator('.fury-drums .fury-pad-only').first(),
  ).toBeVisible();
  await expect(button(floor, 'POWER')).toBeInViewport({ ratio: 1 });
}

// In the held fixture, one spare SPECIAL closes the last down without starting a new take.
async function guacamolar(floor: Locator, gap: number) {
  await floor.locator('.fury-drums').evaluate((drums, offset) => {
    const start = performance.now() - 1500;
    const score = [
      [0, 'R'],
      [62, 'L'],
      [262, 'P'],
      [410, 'R'],
      [410 + offset, 'L'],
      [600, 'P'],
      [690, 'L'],
      [866, 'S'],
      [923, 'S'],
    ] as const;
    for (const [time, key] of score) {
      for (const type of ['pointerdown', 'pointerup']) {
        const target = drums.querySelector('button[data-kick="' + key + '"]');
        if (!target) throw new Error('Missing pad ' + key);
        const event = new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerType: 'touch',
          pointerId: key === 'L' || key === 'P' ? 1 : 2,
          button: 0,
        });
        Object.defineProperty(event, 'timeStamp', {
          value: start + time + (type === 'pointerup' ? 2 : 0),
        });
        target.dispatchEvent(event);
      }
    }
  }, gap);
  await expect(floor.locator('.fury-practice-window')).toHaveAttribute(
    'data-playing',
    'true',
  );
  await expect(floor.locator('[data-result="complete"]')).toBeVisible();
}

test('paused Practice accepts uneven taps at any soundtrack speed, keeps both thumbs reachable and leaves the fight untouched', async ({
  page,
  context,
}) => {
  const run = createFury({ seed: 11 }).checkpoint;
  run.stop = 59;
  run.tally.recent = FOOTWORK.slice(0, 8).map((move) => move.code);
  await prepare(context, { boot: { hold: true, seed: 11 } });
  await mountStandardPad(page);
  const { before, save: saved } = await pauseForMoves(page, run);
  expect(60 / before.grid.beat).toBeCloseTo(219.648);
  await page.getByRole('button', { name: 'Moves', exact: true }).click();
  const book = page.getByRole('dialog', { name: 'Moves' });
  await expect(book).toContainText('Holy Guacamolar');
  await expect(book).toContainText('Each tap gives you 350 ms for the next.');
  await expect(book).toContainText('Tap both within 33 ms, either order.');
  await expect(book).not.toContainText(/beat|BPM|rhythm/i);
  await expect(button(book, 'Practice')).toBeFocused();
  await page.setViewportSize({ width: 320, height: 480 });
  await expect(button(book, 'Back')).toBeInViewport({ ratio: 1 });
  await expect(button(book, 'Practice')).toBeInViewport({ ratio: 1 });
  await sampleFramePad(page, 0);
  await sampleFramePad(page);
  const floor = page.getByRole('dialog', { name: 'Practice' });
  const cue = floor.locator('.fury-receipt');
  await expect(cue).toContainText('350 ms to next tap');
  const title = floor.getByRole('heading');
  await expect(title).toBeFocused();
  await sampleFramePad(page, 14);
  await sampleFramePad(page);
  await expect(title).toBeFocused();
  await sampleFramePad(page, 0);
  await sampleFramePad(page);
  await expect(cue).toContainText('You pressed SPECIAL');
  await expect(title).toBeFocused();
  for (const size of [
    { width: 320, height: 480 },
    { width: 320, height: 568 },
    { width: 568, height: 320 },
  ]) {
    await page.setViewportSize(size);
    await fits(floor);
  }
  await guacamolar(floor, 33);
  await expect(floor).toContainText('Nailed it!');
  await button(floor, 'YEET').click();
  await expect(cue).toHaveAttribute('data-result', 'next');
  await button(floor, 'SPECIAL').click();
  await expect(cue).toHaveAttribute('data-result', 'wrong');
  await expect(cue).toContainText('Use HOOF.');
  await guacamolar(floor, 10);
  await expect(floor).toContainText('Nailed it!');
  await button(floor, 'Back').click();
  await expect(book).not.toContainText(/beat|BPM|rhythm/i);
  await button(book, 'Back').click();
  expect(await furyState(page)).toEqual(before);
  expect(await storedFury(page)).toEqual(saved);
});
