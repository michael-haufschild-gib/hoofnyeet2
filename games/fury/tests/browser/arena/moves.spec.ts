import { test, type Locator } from '@playwright/test';
import {
  FOOTWORK_BILL,
  FOOTWORK_FAMILIES,
} from '../../../src/content/footwork';
import { createFury } from '../../../src/sim/sim';
import { FOOTWORK } from '../../../src/sim/footwork';
import {
  pauseForMoves,
  expect,
  furyState,
  prepare,
  runPlaying,
  seekTick,
  storedFury,
  thumbViewports,
  titleBook,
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

test('the title book groups all fifty payoffs without mounting the ring, then offers four reachable pads on either orientation', async ({
  page,
}) => {
  const entry = await titleBook(page);
  await entry.press('Enter');
  const book = page.getByRole('dialog', { name: 'Moves' });
  await expect(button(book, 'Practice')).toBeFocused();
  await expect(book).toContainText('Beginner');
  await expect(book).toContainText('Each tap gives you 350 ms for the next.');
  await expect(button(book, 'Song')).toHaveCount(0);
  await expect(book).toContainText('Keeps your SPECIAL.');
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
    await fits(book, ['Back', 'All 50', 'Watch', 'Practice']);
  }
  await button(book, 'Watch').click();
  await expect(book.locator('[data-result="watch"]')).toBeVisible();
  await button(book, 'Stop').click();
  await expect(book.locator('[data-result="ready"]')).toBeVisible();
  await expect(book).not.toContainText(/BPM|beat|rhythm/);
  await expect(page.locator('canvas')).toHaveCount(0);
  await button(book, 'Practice').click();
  const floor = page.getByRole('dialog', { name: 'Practice' });
  await expect(button(floor, 'HOOF')).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(1);
  await expect(floor.getByRole('button')).toHaveCount(5);
  await expect(floor.getByRole('heading')).toBeFocused();
  await expect(button(floor, 'POWER')).toHaveAttribute('data-cue', 'true');
  for (const size of thumbViewports) {
    await page.setViewportSize(size);
    await fits(floor, ['HOOF', 'POWER', 'SPECIAL', 'YEET', 'Back']);
    await twoThumbs(floor);
  }
  await page.keyboard.press('d');
  const miss = floor.locator('[data-result="wrong"]');
  await expect(miss).toContainText('You pressed YEET');
  await button(floor, 'SPECIAL').click();
  await expect(miss).toContainText('You pressed YEET');
  await button(floor, 'POWER').click();
  await expect(floor.locator('.fury-steps i').first()).toHaveText('↓');
  await expect(button(floor, 'YEET')).toHaveAttribute('data-cue', 'true');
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
  const { before, save } = await pauseForMoves(page, run);
  const entry = page.getByRole('button', { name: 'Moves', exact: true });
  await expect(entry).toBeVisible();
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await entry.press('Space');
  const book = page.getByRole('dialog', { name: 'Moves' });
  await expect(book).toContainText('Each tap gives you 350 ms for the next.');
  await expect(book).toContainText('Tap both within 33 ms, either order.');
  await button(book, 'Practice').click();
  const floor = page.getByRole('dialog', { name: 'Practice' });
  const hoof = button(floor, 'HOOF');
  await hoof.click({ button: 'right' });
  await expect(floor.locator('[data-result="wrong"]')).toContainText('YEET');
  await hoof.click();
  await hoof.click({ button: 'middle' });
  await expect(floor.locator('[data-result="wrong"]')).toContainText(
    'Box 2 · Use HOOF.',
  );
  await expect(floor.locator('[data-mark="miss"] i')).toHaveText('↑');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowUp');
  await expect(floor.locator('.fury-steps i')).toHaveText(['←', '↑']);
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
  const keys = { L: 'KeyA', R: 'KeyD', P: 'KeyS', S: 'KeyW' };
  const stamps = piece.notes.map((note) => ({
    at: note.slot * 149 + (note.slot % 2) * 36,
    codes: Object.entries(keys)
      .filter(([key]) => note.key.includes(key))
      .map(([, code]) => code),
  }));
  // The held fixture draws no frames. A second standalone S confirms the
  // last solo without doubling as the first button of the next attempt.
  stamps.push({ at: (stamps.at(-1)?.at ?? 0) + 65, codes: ['KeyW'] });
  await floor.evaluate((dialog, notes) => {
    // Zero is a valid first event stamp. Keep each drill independent of page startup.
    for (const note of notes) {
      for (const type of ['keydown', 'keyup']) {
        for (const code of note.codes) {
          const event = new KeyboardEvent(type, {
            code,
            bubbles: true,
            cancelable: true,
          });
          Object.defineProperty(event, 'timeStamp', { value: note.at });
          dialog.dispatchEvent(event);
        }
      }
    }
  }, stamps);
}

function footprint(floor: Locator) {
  return floor
    .locator(
      '.fury-practice-window, .fury-receipt, .fury-steps, .fury-drums button',
    )
    .evaluateAll((nodes) =>
      nodes.map((node) => node.getBoundingClientRect().toJSON()),
    );
}

test('an uneven two-thumb sequence earns two shows in the same opening without changing pads, focus or save', async ({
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
  const title = floor.getByRole('heading');
  await expect(title).toBeFocused();
  const start = await footprint(floor);
  const stage = floor.locator('.fury-practice-window');
  for (let take = 0; take < 2; take++) {
    await playTake(floor);
    await expect(stage).toHaveAttribute('data-playing', 'true');
    await expect(floor.locator('[data-result="complete"]')).toContainText(
      'Nailed it!',
    );
    await expect(floor.locator('[data-mark="done"]')).toHaveCount(8);
    await expect(floor.getByRole('button')).toHaveCount(5);
    await expect(title).toBeFocused();
    expect(await footprint(floor)).toEqual(start);
    if (take === 0) {
      await page.keyboard.press('a');
      await expect(floor.locator('[aria-current="step"] small')).toHaveText(
        '2',
      );
      await expect(stage).not.toHaveAttribute('data-playing', 'true');
      await page.keyboard.press('d');
      await expect(floor.locator('[data-result="wrong"]')).toContainText(
        'Box 2',
      );
      expect(await footprint(floor)).toEqual(start);
    }
  }
  await page.keyboard.press('Escape');
  await expect(button(book, 'Practice')).toBeFocused();
  await expect(book).toContainText('03/50');
  expect(await storedFury(page)).toEqual(save);
});

test('six contrasting moves stay selected after earning them and return directly to their own page on either thumb layout', async ({
  page,
}) => {
  const entry = await titleBook(page);
  const save = await storedFury(page);
  await entry.click();
  const book = page.getByRole('dialog', { name: 'Moves' });
  const floor = page.getByRole('dialog', { name: 'Practice' });
  for (const [index, number] of [1, 2, 7, 4, 3, 9].entries()) {
    await page.setViewportSize(
      index % 2 ? { width: 568, height: 320 } : { width: 320, height: 480 },
    );
    await button(book, 'All 50').click();
    await book
      .getByRole('list', { name: 'All moves' })
      .getByRole('button')
      .nth(number - 1)
      .click();
    await button(book, 'Practice').click();
    const title = floor.getByRole('heading');
    const figure = FOOTWORK[number - 1];
    if (!figure) throw new Error('Missing step');
    await expect(title).toBeFocused();
    await expect(floor.locator('[data-result="ready"]')).toContainText(
      '350 ms to next tap',
    );
    await fits(floor, ['Back', 'HOOF', 'POWER', 'SPECIAL', 'YEET']);
    await playTake(floor, number - 1);
    await expect(floor.locator('[data-result="complete"]')).toBeVisible();
    await expect(title).toHaveText(FOOTWORK_BILL[figure.code].name);
    await expect(floor.getByRole('button')).toHaveCount(5);
    await expect(page.locator('canvas')).toHaveCount(1);
    await button(floor, 'Back').click();
    await expect(button(book, 'Practice')).toBeFocused();
    await expect(book).toContainText('0' + number + '/50');
  }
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
  const { before, save } = await pauseForMoves(page, run);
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
    await fits(book, ['Back', 'All 50', 'Watch', 'Practice']);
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
    await fits(book, ['Back', 'All 50', 'Watch', 'Practice']);
    await button(book, 'All 50').click();
    await expect(rows.nth(47)).toBeFocused();
    await rows.nth(26).click();
    await expect(button(book, 'Practice')).toBeFocused();
  }
  await button(book, 'Previous move').click();
  await expect(book).toContainText('Rest 6s in battle');
  await button(book, 'Practice').click();
  const floor = page.getByRole('dialog', { name: 'Practice' });
  await expect(floor.getByRole('heading')).toBeFocused();
  await button(floor, 'Back').click();
  await expect(button(book, 'Practice')).toBeFocused();
  await expect(book).toContainText('26/50');
  await page.keyboard.press('Escape');
  await expect(entry).toBeFocused();
  expect(await furyState(page)).toEqual(before);
  expect(await storedFury(page)).toEqual(save);
});
