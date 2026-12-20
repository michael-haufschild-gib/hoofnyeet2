import { test, type Locator, type Page } from '@playwright/test';
import {
  FOOTWORK_BILL,
  FOOTWORK_FAMILIES,
} from '../../../src/content/footwork';
import { createFury } from '../../../src/sim/sim';
import { defaultFurySave } from '../../../src/save/save';
import { FOOTWORK } from '../../../src/sim/footwork';
import { TITLE_TRACK, trackBeat } from '../../../src/sim/chart/music';
import {
  continueSaved,
  expect,
  furyState,
  prepare,
  runPlaying,
  seekTick,
  storedFury,
  thumbViewports,
} from '../fury-fixtures';
import { applied } from '../fury-probes';

function button(root: Locator, name: string) {
  return root.getByRole('button', { name, exact: true });
}

async function fits(root: Locator, names: string[]) {
  for (const name of names)
    await expect(button(root, name)).toBeInViewport({ ratio: 1 });
  await expect
    .poll(() =>
      root.evaluate((node) => [
        node.scrollWidth - node.clientWidth,
        node.scrollHeight - node.clientHeight,
      ]),
    )
    .toEqual([0, 0]);
}

async function twoThumbs(floor: Locator) {
  const boxes = await floor.locator('.fury-drums button').evaluateAll((nodes) =>
    nodes.map((node) => {
      const { x, y, width, height } = node.getBoundingClientRect();
      return { x, y, width, height };
    }),
  );
  const [hoof, power, special, yeet] = boxes;
  if (!hoof || !power || !special || !yeet)
    throw new Error('Four visible rehearsal pads required');
  expect(
    Math.min(...boxes.map((box) => Math.min(box.width, box.height))),
  ).toBeGreaterThanOrEqual(44);
  expect(hoof.x).toBeLessThan(yeet.x);
  expect(power.x).toBeLessThan(special.x);
  if (hoof.y === power.y) {
    expect(hoof.x).toBeLessThan(power.x);
    expect(special.x).toBeLessThan(yeet.x);
    expect(yeet.y).toBe(hoof.y);
  } else {
    expect([hoof.x, yeet.x]).toEqual([power.x, special.x]);
    expect([hoof.y, special.y]).toEqual([yeet.y, power.y]);
    expect(hoof.y).toBeLessThan(power.y);
  }
}

async function titleBook(page: Page) {
  const run = { ...createFury({ seed: 11 }).checkpoint, stop: 196 };
  await prepare(page.context(), {
    save: { run, tutorialDone: true },
    boot: { hold: true },
  });
  await page.goto('/');
  const entry = page.getByRole('button', { name: 'Moves', exact: true });
  await expect(entry).toBeVisible();
  return entry;
}

test('the title book groups all fifty payoffs without mounting the ring, then offers four reachable pads on either orientation', async ({
  page,
}) => {
  const entry = await titleBook(page);
  await entry.press('Enter');
  const book = page.getByRole('dialog', { name: 'Moves' });
  await expect(button(book, 'Practice')).toBeFocused();
  await expect(book).toContainText('Beginner');
  await expect(book).toContainText('Take this beat into any fight.');
  await expect(book).toContainText('No SPECIAL charge needed.');
  await button(book, 'All 50').click();
  const list = book.getByRole('list', { name: 'All moves' });
  const rows = list.getByRole('button');
  await expect(rows).toHaveCount(50);
  await expect(list.getByRole('heading')).toContainText(
    Object.values(FOOTWORK_FAMILIES),
  );
  await expect(rows.locator('span')).toHaveText(
    FOOTWORK.map((fig) => FOOTWORK_BILL[fig.code].name),
  );
  await expect(rows.locator('small')).toHaveText(
    FOOTWORK.map((fig) => FOOTWORK_BILL[fig.code].payoff),
  );
  await rows.last().click();
  await expect(book.getByRole('heading', { level: 2 })).toContainText('50/50');
  await expect(book.locator('li[data-kick="SP"] b span').first()).toBeVisible();
  for (const size of thumbViewports) {
    await page.setViewportSize(size);
    await fits(book, ['Back', 'All 50', 'Watch', 'Slow', 'Practice']);
  }
  await button(book, 'Watch').click();
  await expect(book.locator('[data-result="watch"]')).toBeVisible();
  await button(book, 'Slow').click();
  await expect(book).toContainText('80 BPM');
  await expect(book).toContainText('Half speed for practice only.');
  await expect(page.locator('canvas')).toHaveCount(0);
  await button(book, 'Practice').click();
  const floor = page.getByRole('dialog', { name: 'Practice' });
  await expect(button(floor, 'HOOF')).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(1);
  for (const size of thumbViewports) {
    await page.setViewportSize(size);
    await fits(floor, ['HOOF', 'POWER', 'SPECIAL', 'YEET', 'Reset']);
    await twoThumbs(floor);
  }
  await page.keyboard.press('s');
  const miss = floor.locator('[data-result="wrong"]');
  await expect(miss).toContainText('You pressed YEET');
  await button(floor, 'POWER').click();
  await expect(miss).toContainText('You pressed YEET');
  await button(floor, 'Retry').click();
  await page.keyboard.press('e');
  await expect(floor.locator('.fury-steps i').first()).toHaveText('↓');
  await page.keyboard.press('Escape');
  await expect(button(book, 'Practice')).toBeFocused();
  await expect(book.getByRole('heading', { level: 2 })).toContainText('50/50');
  await button(book, 'Next move').click();
  await expect(book.getByRole('heading', { level: 2 })).toContainText('01/50');
  await page.keyboard.press('Escape');
  await expect(entry).toBeFocused();
  await expect(page.locator('canvas')).toHaveCount(0);
});

test('a paused rehearsal borrows the single canvas, takes mouse and keyboard downs and returns without downloads or gameplay actions', async ({
  page,
}) => {
  const run = { ...createFury({ seed: 11 }).checkpoint, stop: 19 };
  await prepare(page.context(), { boot: { hold: true, seed: 11 } });
  await continueSaved(
    page,
    { ...defaultFurySave(), run, tutorialDone: true },
    24,
  );
  await page.getByRole('button', { name: 'Pause' }).click();
  const entry = page.getByRole('button', { name: 'Moves', exact: true });
  await expect(entry).toBeVisible();
  const before = await furyState(page);
  const save = await storedFury(page);
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await entry.press('Space');
  const book = page.getByRole('dialog', { name: 'Moves' });
  await expect(book).toContainText(Math.round(60 / before.grid.beat) + ' BPM');
  await expect(book).toContainText('Use this song or the title beat.');
  await button(book, 'Practice').click();
  const floor = page.getByRole('dialog', { name: 'Practice' });
  const hoof = button(floor, 'HOOF');
  await hoof.click({ button: 'right' });
  await expect(floor.locator('[data-result="wrong"]')).toContainText('YEET');
  await button(floor, 'Retry').click();
  await hoof.click({ button: 'middle' });
  await expect(floor.locator('[data-result="wrong"]')).toContainText('SPECIAL');
  await button(floor, 'Retry').click();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('canvas')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(button(book, 'Practice')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(entry).toBeFocused();
  expect(await furyState(page)).toEqual(before);
  expect(await storedFury(page)).toEqual(save);
  expect(requests).toEqual([]);
  await page.getByRole('button', { name: 'Back to the violence' }).click();
  await runPlaying(page);
  await seekTick(page, 32);
  expect(await applied(page)).toEqual(['cancel']);
});

async function playTake(floor: Locator, at = 2) {
  const piece = FOOTWORK[at];
  if (!piece) throw new Error('Missing two-thumb trick');
  const keys = { L: 'KeyA', R: 'KeyS', P: 'KeyE', S: 'KeyW' };
  const stamps = piece.notes.map((note) => ({
    at: note.slot * trackBeat(TITLE_TRACK, 1) * 500,
    codes: Object.entries(keys)
      .filter(([key]) => note.key.includes(key))
      .map(([, code]) => code),
  }));
  await floor.evaluate((dialog, notes) => {
    const start = performance.now();
    for (const note of notes) {
      for (const type of ['keydown', 'keyup']) {
        for (const code of note.codes) {
          const event = new KeyboardEvent(type, {
            code,
            bubbles: true,
            cancelable: true,
          });
          Object.defineProperty(event, 'timeStamp', { value: start + note.at });
          dialog.dispatchEvent(event);
        }
      }
    }
  }, stamps);
}

test('an exact two-thumb phrase earns one full act, Replay and a fresh practice without spending a save', async ({
  page,
}) => {
  const entry = await titleBook(page);
  const save = await storedFury(page);
  if (!save) throw new Error('The title did not migrate its starting save');
  await entry.click();
  const book = page.getByRole('dialog', { name: 'Moves' });
  await button(book, 'Next move').click();
  await button(book, 'Next move').click();
  await button(book, 'Practice').click();
  const floor = page.getByRole('dialog', { name: 'Practice' });
  await expect(button(floor, 'Reset')).toBeFocused();
  await button(floor, 'Watch').click();
  await expect(button(floor, 'Replay')).toHaveCount(0);
  await playTake(floor);
  await expect(button(floor, 'Skip')).toBeFocused();
  await expect(floor.getByRole('group', { name: 'Practice pads' })).toHaveCount(
    0,
  );
  const opening = await floor.locator('.fury-practice-window').boundingBox();
  const rail = await button(floor, 'Skip').boundingBox();
  if (!opening || !rail) throw new Error('Show missing');
  expect(opening.y + opening.height).toBeLessThanOrEqual(rail.y);
  await button(floor, 'Skip').click();
  await expect(floor.locator('[data-result="complete"]')).toBeVisible();
  await button(floor, 'Replay').click();
  await expect(button(floor, 'Skip')).toBeFocused();
  await page.keyboard.press('Escape');
  await button(floor, 'Practice again').click();
  await expect(floor.locator('[data-result="ready"]')).toBeVisible();
  await expect(button(floor, 'Replay')).toHaveCount(0);
  expect(await storedFury(page)).toEqual(save);
});

test('the six-act practice loop advances one real win at a time on either thumb layout and keeps the selected page on exit', async ({
  page,
}) => {
  const entry = await titleBook(page);
  const save = await storedFury(page);
  await entry.click();
  const book = page.getByRole('dialog', { name: 'Moves' });
  await expect(book).toContainText('Act 1/6');
  await button(book, 'Practice').click();
  const floor = page.getByRole('dialog', { name: 'Practice' });
  const next = floor.getByRole('button', { name: /^Next / });
  await button(floor, 'YEET').click();
  await expect(next).toHaveCount(0);
  await button(floor, 'Retry').press('Enter');
  const order = [1, 2, 7, 4, 3, 9];
  for (const [index, number] of order.entries()) {
    await page.setViewportSize(
      index % 2 ? { width: 568, height: 320 } : { width: 320, height: 568 },
    );
    await expect(button(floor, 'Reset')).toBeFocused();
    await expect(floor.locator('[data-result="ready"]')).toContainText(
      'Act ' + (index + 1) + '/6',
    );
    await expect(floor.locator('.fury-score-key')).toContainText('188 ms/box');
    await expect(next).toHaveCount(0);
    await fits(floor, ['HOOF', 'POWER', 'SPECIAL', 'YEET']);
    await playTake(floor, number - 1);
    await button(floor, 'Skip').click();
    await fits(floor, ['Back', 'Practice again', 'Replay']);
    const destination = order[index + 1] ?? 1;
    const figure = FOOTWORK[destination - 1];
    if (!figure) throw new Error('Missing step');
    await expect(next).toContainText(FOOTWORK_BILL[figure.code].name);
    await expect(next).toBeInViewport({ ratio: 1 });
    await next.click();
    await expect(page.locator('canvas')).toHaveCount(1);
  }
  await expect(floor.locator('[data-result="ready"]')).toContainText('Act 1/6');
  await button(floor, 'Back').click();
  await expect(button(book, 'Practice')).toBeFocused();
  await expect(book).toContainText('01/50');
  expect(await storedFury(page)).toEqual(save);
});

test('late pause opens the next fresh move and preserves selected focus, rehearsal and the frozen fight across orientations', async ({
  page,
  context,
}) => {
  const run = createFury({ seed: 11 }).checkpoint;
  run.stop = 196;
  run.perks.push('udder');
  run.tally.recent = FOOTWORK.slice(0, 26).map(({ code }) => code);
  run.resting = [{ code: 'LRLLX.LL', ticks: 610 }];
  await prepare(context, { boot: { hold: true } });
  await continueSaved(
    page,
    { ...defaultFurySave(), run, tutorialDone: true },
    24,
  );
  await page.getByRole('button', { name: 'Pause' }).click();
  const before = await furyState(page);
  const save = await storedFury(page);
  const tip = page.getByText(
    'Fan eats half a heavy hit. Try Fresh #27 within 3 moves.',
  );
  for (const size of thumbViewports) {
    await page.setViewportSize(size);
    await expect(tip).toBeInViewport({ ratio: 1 });
  }
  const entry = page.getByRole('button', { name: 'Moves', exact: true });
  await entry.click();
  const book = page.getByRole('dialog', { name: 'Moves' });
  await expect(button(book, 'Practice')).toBeFocused();
  await expect(book.getByRole('heading', { level: 2 })).toContainText('27/50');
  await expect(book.locator('[data-cover="fresh"]')).toContainText('Fresh');
  for (const size of thumbViewports) {
    await page.setViewportSize(size);
    await fits(book, ['Back', 'All 50', 'Watch', 'Slow', 'Practice']);
    await button(book, 'All 50').click();
    const rows = book
      .getByRole('list', { name: 'All moves' })
      .getByRole('button');
    await expect(rows).toHaveCount(50);
    await expect(rows.nth(26)).toBeFocused();
    await expect(rows.nth(26)).toBeInViewport({ ratio: 1 });
    await expect(rows.nth(25)).toContainText('Rest 6s in battle');
    await expect(rows.nth(24)).toContainText('Ready');
    await rows.nth(47).click();
    await fits(book, ['Back', 'All 50', 'Watch', 'Slow', 'Practice']);
    await button(book, 'All 50').click();
    await expect(rows.nth(47)).toBeFocused();
    await rows.nth(26).click();
    await expect(button(book, 'Practice')).toBeFocused();
  }
  await button(book, 'Previous move').click();
  await expect(book).toContainText('Rest 6s in battle');
  await button(book, 'Practice').click();
  const floor = page.getByRole('dialog', { name: 'Practice' });
  await expect(button(floor, 'Reset')).toBeFocused();
  await button(floor, 'Back').click();
  await expect(button(book, 'Practice')).toBeFocused();
  await expect(book).toContainText('26/50');
  await page.keyboard.press('Escape');
  await expect(entry).toBeFocused();
  expect(await furyState(page)).toEqual(before);
  expect(await storedFury(page)).toEqual(save);
});
