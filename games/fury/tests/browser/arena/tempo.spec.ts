import { test, expect, type Locator, type Page } from '@playwright/test';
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

async function toggleWithPad(page: Page, dialog: Locator, name = 'Song') {
  const song = button(dialog, name);
  await sampleFramePad(page, 14);
  await expect(song).toBeFocused();
  await sampleFramePad(page);
  await sampleFramePad(page, 0);
  await sampleFramePad(page);
}

async function fits(floor: Locator, next = 'Song') {
  const tools = floor.locator('.fury-move-tools button');
  await expect(tools).toHaveText(['Watch', 'Slow', next, 'Reset']);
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

// Holy Guacamolar, right thumb leading the pair. Both fingers lift before the rest.
async function guacamolar(floor: Locator, beat: number) {
  await floor.locator('.fury-drums').evaluate((drums, seconds) => {
    const start = performance.now();
    const score = ['R', 'L', 'P', 'RL', '', 'P', 'L', 'S'];
    for (const [box, keys] of score.entries()) {
      for (const type of ['pointerdown', 'pointerup']) {
        for (const key of keys) {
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
            value:
              start + box * seconds * 500 + (type === 'pointerup' ? 60 : 0),
          });
          target.dispatchEvent(event);
        }
      }
    }
  }, beat);
  await button(floor, 'Skip').click();
  await expect(floor.locator('[data-result="complete"]')).toBeVisible();
}

test('paused Practice on a fast clock takes three counts, keeps both thumbs reachable and leaves the fight untouched', async ({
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
  await expect(book).toContainText('Title · 160 BPM');
  await expect(button(book, 'Practice')).toBeFocused();
  await page.setViewportSize({ width: 320, height: 480 });
  await expect(button(book, 'Back')).toBeInViewport({ ratio: 1 });
  await expect(button(book, 'Practice')).toBeInViewport({ ratio: 1 });
  await toggleWithPad(page, book);
  await expect(book).toContainText('Song · 220 BPM');
  await button(book, 'Slow').click();
  await expect(book).toContainText('Song · 110 BPM');
  await button(book, 'Practice').click();
  const floor = page.getByRole('dialog', { name: 'Practice' });
  const count = floor.locator('.fury-score-key');
  await expect(count).toContainText('Song · 273 ms/box');
  await expect(button(floor, 'Reset')).toBeFocused();
  await toggleWithPad(page, floor, '3 in 2');
  await expect(count).toContainText('3 in 2 · 364 ms/box');
  await expect(floor.locator('.fury-steps')).toHaveAttribute(
    'data-count',
    'Three',
  );
  await fits(floor, 'Title');
  await expect(button(floor, 'Title')).toBeFocused();
  await sampleFramePad(page, 0);
  await sampleFramePad(page);
  await expect(count).toContainText('Title · 375 ms/box');
  for (const size of [
    { width: 320, height: 568 },
    { width: 568, height: 320 },
  ]) {
    await page.setViewportSize(size);
    await fits(floor);
  }
  await button(floor, 'Watch').click();
  await button(floor, 'Slow').click();
  await expect(floor.locator('[data-result="ready"]')).toBeVisible();
  await expect(count).toContainText('Title · 188 ms/box');
  await guacamolar(floor, 60 / 160);
  await expect(floor).toContainText('Same rhythm, any song.');
  await button(floor, 'Practice again').click();
  await button(floor, 'HOOF').click();
  await expect(button(floor, 'Retry')).toBeVisible();
  await button(floor, 'Song').click();
  await expect(button(floor, 'Reset')).toBeVisible();
  await expect(count).toContainText('Song · 137 ms/box');
  await guacamolar(floor, before.grid.beat);
  await button(floor, 'Back').click();
  await expect(book).toContainText('Song · 220 BPM');
  await expect(book).toContainText('Try 3 in 2 for more room.');
  await button(book, '3 in 2').click();
  await expect(book).toContainText('Three boxes per two beats.');
  await expect(book).toContainText('3 in 2 · 220 BPM · 182 ms/box');
  await button(book, 'Practice').click();
  await expect(count).toContainText('3 in 2 · 182 ms/box');
  await expect(
    floor.locator('.fury-drums .fury-key-only').first(),
  ).toBeVisible();
  await expect(button(floor, 'Title')).toBeInViewport({ ratio: 1 });
  await guacamolar(floor, (before.grid.beat * 4) / 3);
  await expect(floor).toContainText('Three boxes per two beats.');
  await button(floor, 'Back').click();
  await button(book, 'Title').click();
  await expect(book).toContainText('Title · 160 BPM');
  await button(book, 'Back').click();
  expect(await furyState(page)).toEqual(before);
  expect(await storedFury(page)).toEqual(saved);
});
