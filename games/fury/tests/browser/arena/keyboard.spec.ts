import { test, expect, type Page } from '@playwright/test';
import { defaultFurySave } from '../../../src/save/save';
import { specialReady } from '../../../src/sim/combat/charge';
import { createFury } from '../../../src/sim/sim';
import {
  prepare,
  prepareDoubles,
  continueSaved,
  furyState,
  runPlaying,
  seekTick,
  storedFury,
} from '../fury-fixtures';
import { applied } from '../fury-probes';

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true });
}

async function editor(page: Page) {
  await button(page, 'Controls').click();
  await button(page, 'Keyboard settings').click();
  const dialog = page.getByRole('dialog', {
    name: 'Keyboard settings',
    exact: true,
  });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function assign(page: Page, old: string, key: string) {
  await button(page, old).click();
  await page.keyboard.press(key);
}

test('the desktop guide previews a swap, cancels capture, saves two keys and reloads them in Moves and Practice', async ({
  page,
  context,
}) => {
  await prepareDoubles(context);
  await page.goto('/');
  const sheet = await editor(page);
  const progress = await storedFury(page);
  await assign(page, 'HOOF key A', 's');
  await expect(sheet).toContainText('S is YEET. Swap it with A on HOOF?');
  await expect(button(page, 'HOOF key A')).toBeVisible();
  await button(page, 'Swap keys').click();
  await expect(button(page, 'YEET key A')).toBeVisible();
  await button(page, 'Cancel').click();
  await button(page, 'Keyboard settings').click();
  await assign(page, 'HOOF key A', 'Escape');
  await expect(sheet).toBeVisible();
  await expect(button(page, 'HOOF key A')).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await assign(page, 'HOOF key A', 'q');
  await assign(page, 'POWER key E', 'Space');
  await expect(button(page, 'POWER key Space')).toBeVisible();
  await button(page, 'Save keys').click();
  await expect(page.locator('.fury-keys kbd')).toHaveText([
    'Q',
    'F',
    '←',
    'Space',
    '↓',
    'W',
    '↑',
    'S',
    'D',
    'J',
    '→',
  ]);
  expect(await storedFury(page)).toEqual(progress);
  await page.reload();
  await button(page, 'Moves').click();
  const book = page.getByRole('dialog', { name: 'Moves', exact: true });
  await expect(book.locator('.fury-move-map .fury-key-only')).toHaveText([
    'Q',
    'Space',
    'W',
    'S',
  ]);
  await expect(book.locator('.fury-steps b')).toHaveText(['Q', 'Q', '␣', 'W']);
  await button(page, 'Practice').click();
  await expect(button(page, 'HOOF')).toBeVisible();
  await page.keyboard.press('a');
  await page.keyboard.press('q');
  await expect(page.locator('.fury-studio .fury-steps i').first()).toHaveText(
    'Q',
  );
  await page.keyboard.press('Escape');
  await expect(button(page, 'Practice')).toBeFocused();
  await page.keyboard.press('Escape');
  await editor(page);
  await button(page, 'Restore defaults').click();
  await button(page, 'Save keys').click();
  await expect(page.locator('.fury-keys kbd')).toHaveText([
    '←',
    'A',
    '↓',
    'E',
    '↑',
    'W',
    '→',
    'S',
    'D',
  ]);
});

test('a held SPECIAL can be rebound on Pause and released after Resume without spending the bank or leaving a stuck key', async ({
  page,
  context,
}) => {
  const seed = 11;
  const run = createFury({ seed }).checkpoint;
  run.stop = 19;
  run.tries = 1;
  run.tally.hits = 20;
  run.tally.drawnSpecial = 'copter';
  await prepare(context, { boot: { hold: true, seed } });
  await continueSaved(
    page,
    { ...defaultFurySave(), tutorialDone: true, runs: 3, run },
    146,
  );
  await page.keyboard.down('w');
  await seekTick(page, 148);
  expect((await furyState(page)).meter.solo?.kind).toBe('gold');
  await button(page, 'Pause').click();
  await editor(page);
  await assign(page, 'SPECIAL key W', 'h');
  await button(page, 'Save keys').click();
  await button(page, 'Back').click();
  await button(page, 'Back to the violence').click();
  await runPlaying(page);
  await page.keyboard.up('w');
  await page.keyboard.press('w');
  await seekTick(page, 165);
  expect(await applied(page)).toEqual(['sDown', 'cancel']);
  expect(specialReady(await furyState(page))).toBe(true);
  await page.keyboard.press('h');
  await seekTick(page, 170);
  expect((await furyState(page)).meter.special).toMatchObject({
    id: 'copter',
    startTick: 170,
  });
  expect(await applied(page)).toEqual(['sDown', 'cancel', 'sDown', 'sUp']);
});
