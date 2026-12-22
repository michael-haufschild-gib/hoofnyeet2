import { test, type Page } from '@playwright/test';
import { defaultFurySave } from '../../../src/save/save';
import { createFury } from '../../../src/sim/sim';
import { STEP } from '../../../src/sim/tuning';
import { powerCount } from '../../../src/sim/types/footwork';
import { optionsFor, planRun } from '../../../src/ui/selection';
import {
  callFury,
  expect,
  FIFTH_LEVEL,
  furyState,
  prepare,
  runPlaying,
  seekTick,
  storedFury,
} from '../fury-fixtures';
import { applied } from '../fury-probes';
import { mountStandardPad, sampleFramePad } from '../arena/controller';

const name = 'I wanna watch';
const seed = 11;

function watchButton(page: Page) {
  return page.getByRole('button', { name, exact: true });
}

function stopButton(page: Page) {
  return page.getByRole('button', { name: 'Stop', exact: true });
}

async function lobby(page: Page) {
  await prepare(page.context(), {
    boot: { hold: true, seed },
    save: { tutorialDone: true, run: FIFTH_LEVEL, best: 32191, kills: 791 },
  });
  await page.goto('/');
  await expect(watchButton(page)).toBeVisible();
  const snapshot = await storedFury(page);
  expect(JSON.parse(snapshot ?? '{}')).toMatchObject({
    data: { best: 32191, kills: 791, run: { stop: 4 } },
  });
  return snapshot;
}

async function selectLevel(page: Page, level: number) {
  await watchButton(page).click();
  const gate = page.getByRole('dialog', { name, exact: true });
  const entry = gate.getByRole('spinbutton', { name: 'Level', exact: true });
  await entry.fill(String(level));
  await gate
    .getByRole('button', { name: 'Watch level ' + level, exact: true })
    .click();
  await expect(stopButton(page)).toBeInViewport({ ratio: 1 });
}

function freeLevel(level: number) {
  const save = defaultFurySave();
  const options = optionsFor(planRun({ freeLevel: level }, save, seed), save);
  return createFury(options);
}

async function showing(page: Page, level: number) {
  await selectLevel(page, level);
  await runPlaying(page);
  await expect(page.getByRole('dialog', { name: 'Controls' })).toHaveCount(0);
  await expect(page.locator('.fury-canvas canvas')).toHaveCount(1);
  await expect(
    page.getByRole('button', { name: 'Pause', exact: true }),
  ).toHaveCount(0);
  const initial = await furyState(page);
  const free = freeLevel(level);
  expect(initial.stop).toBe(level - 1);
  expect(initial.checkpoint).toEqual(free.checkpoint);
  expect(initial.perks).toEqual(free.perks);
  expect([initial.seed, initial.tutorial]).toEqual([seed, false]);
  return initial;
}

async function returned(page: Page, save: string | null) {
  await expect(watchButton(page)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Arena' })).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: /Keep kicking.*level 5/ }),
  ).toBeVisible();
  expect(await storedFury(page)).toBe(save);
}

test('a spectator sees a real boss win and an automatic reward, then Escape gives the next fight back to the keyboard', async ({
  page,
}) => {
  const save = await lobby(page);
  await showing(page, 1);
  for (const key of ['a', 'd', 'w', 's']) await page.keyboard.press(key);
  await seekTick(page, 6);
  expect(await applied(page)).toEqual([]);
  await seekTick(page, 11000);
  const clear = await furyState(page);
  expect(clear.phase).toBe('pick');
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: 'Buttercup picked Bowling Shoes.' }),
  ).toHaveCount(1);
  expect(clear.tally.perfects).toBeGreaterThanOrEqual(5);
  expect(clear.tally.lastSpecial?.uses ?? 0).toBeGreaterThan(0);
  await expect(stopButton(page)).toBeInViewport({ ratio: 1 });
  const choice = page.locator('.fury-perk[data-chosen]');
  await expect(choice).toBeVisible();
  await expect(choice).toBeDisabled();
  await page.keyboard.press('2');
  await page.keyboard.press('ArrowRight');
  expect(await furyState(page)).toEqual(clear);
  await callFury(page, 'release');
  await expect.poll(async () => (await furyState(page)).stop).toBe(1);
  const result = await furyState(page);
  expect(result.perks).toEqual(['pinball']);
  const picked = await page.evaluate(
    () =>
      window.__kiln
        ?.log()
        .inputs.find(
          ([, action]) =>
            action && typeof action === 'object' && 'pick' in action,
        )?.[0],
  );
  if (picked === undefined) throw Error('Missing automatic choice.');
  const traySeconds = (picked - 1) * STEP - clear.since;
  expect(traySeconds).toBeGreaterThanOrEqual(0.6);
  expect(traySeconds).toBeLessThan(1);
  expect(result.tally.deaths).toBe(0);
  expect(await applied(page)).toContainEqual({
    pick: clear.offer.indexOf('pinball'),
  });
  await page.keyboard.press('Escape');
  await returned(page, save);
  await page.getByRole('button', { name: /Keep kicking.*level 5/ }).click();
  await runPlaying(page);
  await page.keyboard.press('d');
  await expect.poll(() => applied(page)).toContain('R');
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('button', { name: 'Back to the violence' }),
  ).toBeVisible();
});

const touch = test.extend({
  hasTouch: true,
  viewport: { width: 320, height: 568 },
});

touch(
  'Stop in a late fight and Escape during the prize tray preserve the campaign and restore the title',
  async ({ page }) => {
    await page.addInitScript(() => {
      let pulses = 0;
      Object.defineProperty(navigator, 'vibrate', {
        configurable: true,
        value() {
          pulses += 1;
          document.documentElement.dataset.buzz = String(pulses);
          return true;
        },
      });
    });
    const save = await lobby(page);
    await page.setViewportSize({ width: 568, height: 320 });
    const first = await showing(page, 20);
    expect(powerCount(first.seed, first.stop)).toBe(1);
    await seekTick(page, 13500);
    expect((await furyState(page)).phase).toBe('pick');
    expect(await applied(page)).toContain('P');
    await page.keyboard.press('Escape');
    await returned(page, save);
    await page.setViewportSize({ width: 320, height: 568 });
    for (const level of [129, 200]) {
      const opening = await showing(page, level);
      expect(powerCount(opening.seed, opening.stop)).toBeGreaterThan(20);
      await seekTick(page, 1200);
      expect((await furyState(page)).tally.kills).toBeGreaterThan(
        opening.tally.kills,
      );
      expect(await applied(page)).toContain('P');
      await stopButton(page).click();
      await returned(page, save);
    }
    const buzzes = async () =>
      Number((await page.locator('html').getAttribute('data-buzz')) ?? 0);
    expect(await buzzes()).toBe(0);
    await page.getByRole('button', { name: /Keep kicking.*level 5/ }).click();
    await runPlaying(page);
    await seekTick(page, 880);
    expect(await buzzes()).toBeGreaterThan(0);
  },
);

function latch() {
  let resolve: () => void = () => {};
  const promise = new Promise<void>((release) => {
    resolve = release;
  });
  return { promise, resolve };
}

for (const [item, request] of [
  ['Buttercup download', /\/art\/sprites\/torso\.webp(?:\?|$)/],
  ['spectator script', '**/assets/broadcast-*.js*'],
] as const) {
  test(`a slow ${item} can be stopped before kick-off and its late completion leaves a human run alone`, async ({
    page,
  }) => {
    const save = await lobby(page);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const held = latch();
    const requested = latch();
    const settled = latch();
    await page.route(
      request,
      async (route) => {
        requested.resolve();
        await held.promise;
        try {
          await route.continue();
        } finally {
          settled.resolve();
        }
      },
      { times: 1 },
    );
    try {
      await selectLevel(page, 25);
      await requested.promise;
      await page.keyboard.press('Escape');
      await returned(page, save);
      await page.getByRole('button', { name: /Keep kicking.*level 5/ }).click();
    } finally {
      held.resolve();
    }
    await settled.promise;
    await runPlaying(page);
    await seekTick(page, 72);
    expect((await furyState(page)).checkpoint).toEqual(FIFTH_LEVEL);
    expect(await applied(page)).toEqual([]);
    expect(errors).toEqual([]);
    await expect(stopButton(page)).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Pause', exact: true }),
    ).toBeVisible();
  });
}

touch(
  'three title tickets and the Stop control keep a complete touch target through rotation',
  async ({ page }) => {
    const save = await lobby(page);
    for (const viewport of [
      { width: 320, height: 568 },
      { width: 568, height: 320 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport);
      const row = page.locator('.fury-other-runs button');
      await expect(row).toHaveCount(3);
      await expect(row).toHaveText(['New run', 'Free Play', name]);
      for (const b of await row.all())
        await expect(b).toBeInViewport({ ratio: 1 });
      await expect
        .poll(() =>
          row.evaluateAll((nodes) =>
            nodes.map((n) => {
              const rect = n.getBoundingClientRect();
              return [
                rect.width >= 44,
                rect.height >= 44,
                n.scrollWidth <= n.clientWidth + 1,
              ];
            }),
          ),
        )
        .toEqual([
          [true, true, true],
          [true, true, true],
          [true, true, true],
        ]);
    }
    await watchButton(page).tap();
    const gate = page.getByRole('dialog', { name, exact: true });
    await expect(gate.getByRole('spinbutton')).toHaveValue('1');
    await expect(
      gate.getByRole('heading', { name, exact: true }),
    ).toBeVisible();
    await gate
      .getByRole('button', { name: 'Watch level 1', exact: true })
      .tap();
    await runPlaying(page);
    await seekTick(page, 660);
    await page.setViewportSize({ width: 568, height: 320 });
    const stop = stopButton(page);
    await expect(stop).toBeInViewport({ ratio: 1 });
    await expect
      .poll(() =>
        stop.evaluate((el) => {
          const { width, height } = el.getBoundingClientRect();
          return [width, height];
        }),
      )
      .toEqual([44, 44]);
    await stop.tap();
    await returned(page, save);
  },
);

test('a controller can dial up level 61, release the held start press and back out without a career write', async ({
  page,
}) => {
  await mountStandardPad(page);
  const saved = await lobby(page);
  async function hit(button: number) {
    await sampleFramePad(page, button);
    await sampleFramePad(page);
  }
  for (let i = 0; i < 4; i++) await hit(13);
  await expect(watchButton(page)).toBeFocused();
  await hit(0);
  const gate = page.getByRole('dialog', { name, exact: true });
  await expect(
    gate.getByRole('button', { name: 'Watch level 1', exact: true }),
  ).toBeFocused();
  await hit(5);
  await hit(12);
  await expect(
    gate.getByRole('button', { name: 'Watch level 61', exact: true }),
  ).toBeFocused();
  await sampleFramePad(page, 0);
  await runPlaying(page);
  await sampleFramePad(page, 0);
  await seekTick(page, 660);
  await expect(stopButton(page)).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Arena' }),
  ).toHaveAccessibleDescription(/computer.*Stop/);
  expect((await furyState(page)).stop).toBe(60);
  await sampleFramePad(page);
  await hit(1);
  await returned(page, saved);
});
