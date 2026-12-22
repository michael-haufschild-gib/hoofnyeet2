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
  startRun,
  storedFury,
} from '../fury-fixtures';
import { applied, stampHeldInputs } from '../fury-probes';

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true });
}

async function editor(page: Page) {
  await button(page, 'Controls').click();
  await button(page, 'Keyboard & mouse').click();
  const dialog = page.getByRole('dialog', {
    name: 'Keyboard & mouse',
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
  await assign(page, 'HOOF key A', 'd');
  await expect(sheet).toContainText('D is YEET. Swap it with A on HOOF?');
  await expect(button(page, 'HOOF key A')).toBeVisible();
  await button(page, 'Swap').click();
  await expect(button(page, 'YEET key A')).toBeVisible();
  await button(page, 'Cancel').click();
  await button(page, 'Keyboard & mouse').click();
  await assign(page, 'HOOF key A', 'Escape');
  await expect(sheet).toBeVisible();
  await expect(button(page, 'HOOF key A')).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await assign(page, 'HOOF key A', 'q');
  await assign(page, 'POWER key S', 'Space');
  await expect(button(page, 'POWER key Space')).toBeVisible();
  await button(page, 'Save controls').click();
  await expect(page.locator('.fury-keys kbd')).toHaveText([
    'Q',
    '←',
    'Space',
    '↓',
    'W',
    '↑',
    'D',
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
    'D',
  ]);
  await expect(book.locator('.fury-steps b')).toHaveText(['Q', 'Q', '␣', 'W']);
  await button(page, 'Practice').click();
  await expect(button(page, 'HOOF')).toBeVisible();
  await expect(page.locator('.fury-drums .fury-key-only span')).toHaveText([
    'Q · ←',
    'Left click',
    'Space · ↓',
    'Scroll ↕',
    'W · ↑',
    'Middle click',
    'D · →',
    'Right click',
  ]);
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
  await button(page, 'Save controls').click();
  await expect(page.locator('.fury-keys kbd')).toHaveText([
    'A',
    '←',
    'S',
    '↓',
    'W',
    '↑',
    'D',
    '→',
  ]);
});

async function heldBank(page: Page, hits: number) {
  const seed = 11;
  const run = createFury({ seed }).checkpoint;
  run.stop = 19;
  run.tries = 1;
  run.tally.hits = hits;
  run.tally.drawnSpecial = 'copter';
  await prepare(page.context(), { boot: { hold: true, seed } });
  await continueSaved(
    page,
    { ...defaultFurySave(), tutorialDone: true, runs: 3, run },
    146,
  );
}

test('a held SPECIAL can be rebound on Pause and released after Resume without spending the bank or leaving a stuck key', async ({
  page,
}) => {
  await heldBank(page, 20);
  await page.keyboard.down('w');
  await seekTick(page, 148);
  expect((await furyState(page)).meter.solo?.kind).toBe('gold');
  await button(page, 'Pause').click();
  await editor(page);
  await assign(page, 'SPECIAL key W', 'h');
  await button(page, 'Save controls').click();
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

async function scroll(page: Page, delta: number) {
  await page.evaluate(() => {
    delete document.body.dataset.wheel;
    window.addEventListener(
      'wheel',
      (event) => {
        document.body.dataset.wheel = String(event.defaultPrevented);
      },
      { once: true },
    );
  });
  await page.mouse.wheel(0, delta);
  await expect(page.locator('body')).toHaveAttribute('data-wheel', 'true');
}

test('scrolling in either direction taps POWER and a simultaneous wheel click in either order preserves a full SPECIAL', async ({
  page,
}) => {
  await heldBank(page, 15);
  await stampHeldInputs(page);
  await page.mouse.move(180, 200);
  await scroll(page, 100);
  await seekTick(page, 155);
  await scroll(page, -100);
  await seekTick(page, 168);
  await page.mouse.down({ button: 'middle' });
  await scroll(page, 100);
  await page.mouse.up({ button: 'middle' });
  await seekTick(page, 182);
  await scroll(page, -100);
  await page.mouse.click(180, 200, { button: 'middle' });
  await seekTick(page, 202);
  expect(await applied(page)).toEqual([
    'P',
    'P',
    'sDown',
    { key: 'P', held: 'S' },
    'sUp',
    'P',
    { key: 'S', held: 'P' },
    'sUp',
  ]);
  const state = await furyState(page);
  expect(state.tally.hits).toBe(15);
  expect(state.tally.lastSpecial?.uses ?? 0).toBe(0);
  expect(state.meter.special?.id ?? 'idle').toBe('idle');
});

test('mouse controls support side buttons, confirm collisions and apply independently after reload', async ({
  page,
  context,
}) => {
  await prepareDoubles(context);
  await page.goto('/');
  const sheet = await editor(page);
  const mouse = (pad: string) =>
    sheet.getByRole('combobox', { name: pad + ' mouse' });
  await expect(sheet.getByRole('combobox')).toHaveCount(4);
  for (const action of ['POWER', 'HOOF', 'YEET', 'SPECIAL'])
    await expect(
      sheet.getByRole('group', { name: action }).getByRole('button'),
    ).toHaveCount(2);
  await mouse('HOOF').selectOption('3');
  await mouse('YEET').selectOption('4');
  await mouse('SPECIAL').selectOption('wheel');
  await expect(sheet).toContainText('Scroll ↕ is POWER.');
  await expect(mouse('POWER')).toHaveValue('wheel');
  await button(page, 'Swap').click();
  await expect(mouse('POWER')).toHaveValue('1');
  await button(page, 'Save controls').click();
  await expect(page.locator('.fury-click')).toHaveText([
    'Mouse 4',
    'Middle click',
    'Scroll ↕',
    'Mouse 5',
  ]);
  await page.reload();
  await editor(page);
  await expect(mouse('HOOF')).toHaveValue('3');
  await expect(mouse('SPECIAL')).toHaveValue('wheel');
  await expect(mouse('YEET')).toHaveValue('4');
  await expect(mouse('POWER')).toHaveValue('1');
  await button(page, 'Cancel').click();
  await button(page, 'Back').click();
  await startRun(page, 'Keep kicking');
  await stampHeldInputs(page);
  await page.mouse.click(180, 200);
  await page.mouse.click(180, 200, { button: 'middle' });
  await seekTick(page, 15);
  expect(await applied(page)).toEqual(['P']);
  await scroll(page, 90);
  await seekTick(page, 30);
  expect(await applied(page)).toEqual(['P', 'sDown', 'sUp']);
});

// Native input and Practice's animation frames must share the same clock.
// Assertions and protocol round trips between downs aren't part of a move.
async function drillKey(page: Page, key: string) {
  await page.keyboard.press(key);
  await page.clock.runFor(85);
}

test('keys, arrows and the mouse repeat one real drill including both scroll directions and a wheel click', async ({
  page,
  context,
}) => {
  const run = { ...createFury({ seed: 11 }).checkpoint, stop: 19 };
  await prepare(context, {
    boot: { seed: 11 },
    save: { tutorialDone: true, run },
  });
  await page.clock.install();
  await page.goto('/');
  await button(page, 'Moves').click();
  await button(page, 'Practice').click();
  const ring = page.locator('.fury-studio');
  const title = ring.getByRole('heading');
  await expect(title).toBeFocused();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  const won = ring.locator('[data-result="complete"]');
  const stage = ring.locator('.fury-practice-window');
  const box = await stage.boundingBox();
  if (!box) throw new Error('Missing drill stage');
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  for (const keys of [
    ['a', 'a', 's', 'w'],
    ['ArrowLeft', 'ArrowLeft', 'ArrowDown', 'ArrowUp'],
  ]) {
    for (const key of keys) await drillKey(page, key);
    await expect(won).toContainText('Nailed it!');
    await expect(stage).toHaveAttribute('data-playing', 'true');
  }
  for (const [delta, gap] of [
    [100, 351],
    [100, 350],
    [-100, 140],
  ] as const) {
    await page.clock.runFor(85);
    await page.mouse.click(x, y);
    await page.clock.runFor(85);
    await page.mouse.click(x, y);
    await expect(button(page, 'POWER')).toHaveAttribute('data-cue', 'true');
    await page.clock.runFor(gap);
    await scroll(page, delta);
    if (gap === 351) {
      const late = ring.locator('[data-result="late"]');
      await expect(late).toContainText('Box 3 · POWER too late.');
      continue;
    }
    await expect(button(page, 'SPECIAL')).toHaveAttribute('data-cue', 'true');
    await page.clock.runFor(85);
    await page.mouse.click(x, y, { button: 'middle' });
    await page.clock.runFor(85);
    await expect(won).toContainText('Nailed it!');
    await expect(title).toBeFocused();
  }
  await page.clock.resume();
});

test('a paid opener drilled on pause transfers to the first live level 20 command without spending the saved copter', async ({
  page,
}) => {
  await page.clock.install();
  await heldBank(page, 15);
  const before = await furyState(page);
  await button(page, 'Pause').click();
  await button(page, 'Moves').click();
  await button(page, 'Practice').click();
  await expect(button(page, 'HOOF')).toHaveAttribute('data-cue', 'true');
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  const presses = [
    [154, 'a'],
    [174, 'a'],
    [216, 's'],
    [236, 'w'],
  ] as const;
  for (const [, key] of presses) await drillKey(page, key);
  // No frames in a held fixture. A non-opener closes the preceding solo.
  await page.keyboard.press('d');
  await expect(
    page.locator('.fury-studio [data-result="complete"]'),
  ).toContainText('Nailed it!');
  await page.clock.resume();
  await page.keyboard.press('Escape');
  await expect(button(page, 'Practice')).toBeFocused();
  await page.keyboard.press('Escape');
  expect(await furyState(page)).toEqual(before);
  await button(page, 'Back to the violence').click();
  await runPlaying(page);
  await stampHeldInputs(page);
  for (const [tick, key] of presses) {
    await seekTick(page, tick);
    await page.keyboard.press(key);
  }
  await seekTick(page, 241);
  const after = await furyState(page);
  const move = after.meter.special?.footwork;
  expect(move).toMatchObject({ code: 'LLRR.LL', side: -1 });
  expect(after.tally.drawnSpecial).toBe('copter');
  const expected = ['cancel', 'L', 'L', 'P', 'sDown', 'sUp'];
  expect(await applied(page)).toEqual(expected);
});
