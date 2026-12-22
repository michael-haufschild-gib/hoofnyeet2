import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { createFury } from '../../../src/sim/sim';
import { mountStandardPad, sampleFramePad } from '../arena/controller';
import { fourTickets, lastBribe, prizeBooth, shopWithRampage } from './booth';
import { perfectBot, recordFury } from '../../support/fury-bot';
import {
  furyState,
  prepare,
  seekTick,
  startRun,
  tapsIn,
  thumbViewports,
} from '../fury-fixtures';

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

async function checkTickets(page: Page) {
  const prizes = page.getByRole('region', { name: 'Choose a perk' });
  const buttons = await prizes.getByRole('button').all();
  for (const size of thumbViewports) {
    await page.setViewportSize(size);
    for (const button of buttons)
      await expect(button).toBeInViewport({ ratio: 1 });
  }
}

test('a four choice ticket shows the wallet through a paid bribe, then banks the tapped machine or perk', async ({
  page,
}) => {
  const { prizes, coins } = await prizeBooth(page, fourTickets());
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

test('two thumbs on one tray pay for one bribe and cannot pick a card that has not appeared yet', async ({
  page,
}) => {
  const run = createFury({ seed: 1000 }).checkpoint;
  run.tries = 1;
  run.tally.coins = 85;
  const { prizes, coins } = await prizeBooth(page, run);
  const cards = prizes.locator('button.fury-perk');
  const bribe = prizes.getByRole('button', { name: /Bribe the corpse/ });
  await expect(cards).toHaveCount(3);
  await prizes.evaluate((tray) => {
    const pay = tray.querySelector<HTMLButtonElement>('.fury-reroll');
    const left = tray.querySelector<HTMLButtonElement>('.fury-perk');
    if (!pay || !left) throw new Error('Missing bribe or first card');
    pay.click();
    pay.click();
    left.click();
  });
  const once = await furyState(page);
  expect(once.phase).toBe('pick');
  expect(once.tally.coins).toBe(coins - 10);
  await expect(bribe).toContainText('20');
  await bribe.tap();
  const twice = await furyState(page);
  expect(twice.tally.coins).toBe(coins - 30);
  await cards.first().tap();
  const banked = await furyState(page);
  expect(banked.phase).toBe('travel');
  expect(banked.perks).toEqual([twice.offer[0]]);
});

test('the next draw after a pad bribe needs a fresh tap even if a thumb was already down', async ({
  page,
  context,
  browserName,
}) => {
  await mountStandardPad(page);
  const { bribe, coins } = await prizeBooth(page, fourTickets());
  await sampleFramePad(page);
  const client =
    browserName === 'chromium' ? await context.newCDPSession(page) : null;
  if (client) {
    const rect = await bribe.boundingBox();
    if (!rect) throw new Error('Missing bribe');
    const finger = {
      x: rect.x + rect.width / 2,
      y: rect.y + rect.height / 2,
      id: 1,
    };
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [finger],
    });
  }
  await bribe.focus();
  await sampleFramePad(page, 0);
  await expect(bribe).toContainText('20');
  await sampleFramePad(page);
  if (client) {
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await client.detach();
    await sampleFramePad(page);
  }
  expect((await furyState(page)).tally.coins).toBe(coins - 10);
  await bribe.tap();
  expect((await furyState(page)).tally.coins).toBe(coins - 30);
});

test('the last bribe advertises one new prize and the corpse cannot charge a second time', async ({
  page,
}) => {
  const { prizes, coins } = await prizeBooth(page, lastBribe());
  const bribe = prizes.getByRole('button', { name: /Bribe the corpse/ });
  await expect(bribe).toContainText('1 fresh pick');
  const cards = prizes.locator('button.fury-perk');
  const before = await cards.allTextContents();
  expect(before).toHaveLength(4);
  await bribe.focus();
  await bribe.tap();
  const shut = prizes.getByRole('button', { name: /Picked clean/ });
  await expect(shut).toBeDisabled();
  await expect(prizes).toBeFocused();
  const after = await cards.allTextContents();
  expect(after.slice(1)).toEqual(before.slice(1));
  expect(before).not.toContain(after[0]);
  await checkTickets(page);
  const final = await furyState(page);
  expect(final.tally.coins).toBe(coins - 10);
  expect(final.offer).toEqual(['wig', 'aftershock', 'vows', 'beater']);
  await cards.first().tap();
  expect((await furyState(page)).perks.at(-1)).toBe('wig');
});

async function continueAfterPrize(page: Page) {
  expect((await furyState(page)).phase).toBe('travel');
  await page.reload();
  await startRun(page, 'Keep kicking');
  const loaded = await furyState(page);
  expect(loaded.stop).toBe(9);
  return loaded;
}

test('an empty garage gets a free Fridge and can buy the wider MK2 on the same ticket', async ({
  page,
}) => {
  const run = { ...createFury({ seed: 9 }).checkpoint, stop: 8 };
  const { prizes } = await prizeBooth(page, run);
  await expect(prizes).toHaveAccessibleDescription(
    'Pick any perk. Falling Fridge rides free.',
  );
  const fridge = prizes.getByRole('button', {
    name: /Upgrade Falling Fridge MK2/,
  });
  await expect(fridge).toContainText('44 → 40 beats');
  const plate = fridge.locator('[data-page="promotions"]');
  await expect(plate).toHaveAttribute('data-row', '0');
  await expect(plate).toHaveAttribute('data-column', '3');
  await expect
    .poll(() =>
      plate.evaluate((p) => getComputedStyle(p, '::before').backgroundImage),
    )
    .toMatch(/^url\(/u);
  await expect(fridge).toBeInViewport({ ratio: 1 });
  expect((await furyState(page)).perks).toEqual([]);
  await fridge.tap();
  const loaded = await continueAfterPrize(page);
  expect(loaded.perks).toEqual(['fridge', 'fridge']);
  expect(loaded.gadgets.map((g) => g.level)).toEqual([2]);
});

test('the Falling Fridge ticket shows the free hire and Continue loads the promised MK3 exactly once', async ({
  page,
}) => {
  const run = createFury({ seed: 12, perks: ['fridge'] }).checkpoint;
  run.stop = 8;
  const { prizes } = await prizeBooth(page, run);
  await expect(prizes).toHaveAccessibleDescription(
    'Pick any perk. Falling Fridge MK2 rides free.',
  );
  const fridge = prizes.getByRole('button', {
    name: /Upgrade Falling Fridge MK3/,
  });
  await expect(fridge).toBeVisible();
  await expect(fridge).toContainText('40 → 36 beats');
  await expect(fridge.locator('[data-page="promotions"]')).toHaveAttribute(
    'data-row',
    '2',
  );
  await checkTickets(page);
  await fridge.tap();
  const loaded = await continueAfterPrize(page);
  expect(loaded.perks).toEqual(['fridge', 'fridge', 'fridge']);
  expect(loaded.gadgets.map((g) => g.level)).toEqual([3]);
});

test('a free fridge survives a bribe and joins the next level alongside a different pick', async ({
  page,
}) => {
  const run = createFury({ seed: 12 }).checkpoint;
  run.stop = 8;
  const { prizes } = await prizeBooth(page, run);
  const free = prizes.getByText('Pick any perk. Falling Fridge rides free.');
  await expect(free).toBeVisible();
  await prizes.getByRole('button', { name: /Bribe the corpse/ }).tap();
  expect((await furyState(page)).offer[0]).toBe('beater');
  await expect(prizes.getByRole('button', { name: /Fridge/ })).toHaveCount(0);
  for (const size of thumbViewports) {
    await page.setViewportSize(size);
    await expect(free).toBeInViewport({ ratio: 1 });
  }
  await prizes.getByRole('button', { name: /Egg Beater/ }).tap();
  expect((await continueAfterPrize(page)).perks).toEqual(['beater', 'fridge']);
});

test('holding Enter on the bribe spends once until the key is released and pressed again', async ({
  page,
}) => {
  const run = createFury({ seed: 1000 }).checkpoint;
  run.stop = 1;
  run.tally.coins = 1441;
  const { prizes, coins } = await prizeBooth(page, run);
  const bribe = prizes.getByRole('button', { name: /Bribe the corpse/ });
  await bribe.focus();
  await page.keyboard.down('Enter');
  await expect(bribe).toContainText('20');
  await expect(bribe).toBeFocused();
  for (let repeat = 0; repeat < 6; repeat++) await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  const once = await furyState(page);
  expect(once.tally.coins).toBe(coins - 10);
  await page.keyboard.press('Enter');
  const twice = await furyState(page);
  expect(twice.tally.coins).toBe(coins - 30);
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
    const plate = goose.locator('.fury-machine-icon');
    await expect(plate).toHaveAttribute('data-column', '0');
    await expect(plate).toHaveAttribute('data-row', mk === 2 ? '0' : '2');
    expect(
      await plate.evaluate(
        (icon) => getComputedStyle(icon, '::before').backgroundImage,
      ),
    ).toContain(readFileSync('public/arcade/cast/promotions.webp', 'base64'));
    await expect(goose).toContainText(
      mk === 2 ? '24 → 18 beats' : '18 → 12 beats',
    );
    for (const size of thumbViewports) {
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

test('reading, rerolling in portrait and choosing in landscape preserve the earned Rampage across travel', async ({
  page,
}) => {
  expect(await shopWithRampage(page, 'touch')).toBe(474 - 216);
});
