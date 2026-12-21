import { readFileSync } from 'node:fs';
import { expect, test, type Locator } from '@playwright/test';
import { createFury } from '../../../src/sim/sim';
import { callFury, furyState, runPlaying, seekTick } from '../fury-fixtures';
import { prizeBooth } from './booth';

const SHEET = /^\/arcade\/cast\/(bridle|farrier|saddlebag|sidecar|tack)\.webp$/;

async function checkCard(cards: Locator, id: string) {
  const icon = cards.locator(`[data-prize="${id}"]`);
  await icon.hover();
  const image = icon.locator('img');
  const source = readFileSync('public/arcade/gear/' + id + '.webp', 'base64');
  await expect(image).toHaveAttribute(
    'src',
    'data:image/webp;base64,' + source,
  );
  await expect(image).toHaveJSProperty('naturalWidth', 160);
  if (id !== 'discount') {
    await expect(image).toBeVisible();
    return;
  }
  await expect(image).toBeHidden();
  const plate = await icon.evaluate((node) => {
    const css = getComputedStyle(node, '::before');
    return [css.visibility, css.backgroundSize, css.backgroundImage];
  });
  expect(plate).toEqual([
    'visible',
    '100% 100%',
    expect.stringContaining(source),
  ]);
}

test('Farm buys two offline bribes without borrowing a saddle, then Pause shows the fitted eyes on arrival', async ({
  page,
  context,
}) => {
  const sheets: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (SHEET.test(path)) sheets.push(path);
  });
  // Hold back a single load event to expose the first-paint image on a reroll.
  await page.addInitScript(() => {
    document.addEventListener(
      'load',
      (event) => {
        if (
          event.target instanceof HTMLImageElement &&
          event.target.closest('[data-prize="discount"]')
        )
          event.stopImmediatePropagation();
      },
      true,
    );
  });
  const run = createFury({ seed: 17 }).checkpoint;
  run.tries = 1;
  run.tally.coins = 85;
  const { bribe, cards, coins } = await prizeBooth(page, run);
  await expect(cards.locator('.fury-demo')).toHaveCount(3);
  await callFury(page, 'assetsIdle');
  await context.setOffline(true);
  for (const offer of [
    ['discount', 'udder', 'cupid'],
    ['ghostly', 'beater', 'eyes'],
  ]) {
    await bribe.click();
    expect((await furyState(page)).offer).toEqual(offer);
    for (const id of offer) await checkCard(cards, id);
  }
  expect((await furyState(page)).tally.coins).toBe(coins - 30);
  expect(sheets).toEqual([]);
  await context.setOffline(false);
  await cards.last().click();
  await expect(cards).toHaveCount(0);
  await runPlaying(page);
  const travel = await furyState(page);
  expect(travel.phase).toBe('travel');
  expect(sheets).toEqual(['/arcade/cast/bridle.webp']);
  await context.setOffline(true);
  await seekTick(page, travel.step + 280);
  expect(await furyState(page)).toMatchObject({ stop: 1, perks: ['eyes'] });
  await page.getByRole('button', { name: 'Pause' }).click();
  const preview = page.locator('.fury-pockets');
  const icon = preview.locator('[data-prize="eyes"]');
  await expect(icon).toHaveAttribute('data-page', 'bridle');
  expect(
    await icon.evaluate(
      (node) => getComputedStyle(node, '::before').backgroundImage,
    ),
  ).toContain(readFileSync('public/arcade/cast/bridle.webp', 'base64'));
  await preview.click();
  await expect(page.locator('.fury-inventory img')).toHaveJSProperty(
    'naturalWidth',
    160,
  );
  expect(sheets).toEqual(['/arcade/cast/bridle.webp']);
});
