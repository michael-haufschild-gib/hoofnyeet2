import { defaultFurySave } from '../../../src/save/save';
import { type Page, test } from '@playwright/test';
import {
  FIFTH_LEVEL,
  expect,
  furyState,
  openSavedTitle,
  prepare,
  runPlaying,
  seekTick,
  storedFury,
} from '../fury-fixtures';

const SESSION = /\/assets\/session-[\w-]+\.js(?:\?|$)/;

const DRAW = /\/assets\/pixi-[\w-]+\.js(?:\?|$)/;

for (const [name, module] of [
  ['arena', SESSION],
  ['renderer', DRAW],
] as const) {
  test(`the title works before the ${name} arrives and a delayed first fight consumes no held inputs`, async ({
    page,
    context,
  }) => {
    await prepare(context, {
      save: { tutorialDone: true, run: FIFTH_LEVEL },
      boot: { hold: true, seed: 11 },
    });
    let release = () => {};
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    const files: string[] = [];
    await page.route(module, async (route) => {
      files.push(route.request().url());
      await pending;
      await route.continue();
    });
    await page.goto('/');
    const keep = page.getByRole('button', { name: /Keep kicking/ });
    await expect(keep).toBeVisible();
    expect(files).toEqual([]);
    const saved = await storedFury(page);
    try {
      await keep.click();
      await expect.poll(() => files.length).toBe(1);
      await page.keyboard.down('KeyA');
      await expect(page.getByRole('button', { name: 'Pause' })).toHaveCount(0);
      expect(await storedFury(page)).toBe(saved);
    } finally {
      release();
    }
    await runPlaying(page);
    await page.keyboard.up('KeyA');
    await seekTick(page, 2);
    expect(await page.evaluate(() => window.__kiln?.log().inputs)).toEqual([]);
    await page.keyboard.press('KeyD');
    await seekTick(page, 4);
    expect(await page.evaluate(() => window.__kiln?.log().inputs)).toEqual([
      [3, 'R'],
    ]);
    expect((await furyState(page)).stop).toBe(4);
    expect(files).toHaveLength(1);
  });
}

const phone = test.extend({
  hasTouch: true,
  viewport: { width: 390, height: 844 },
});

phone(
  'a phone interruption before the arena arrives opens the first playable frame on Pause and resumes the saved fight',
  async ({ page, context }) => {
    await prepare(context, {
      save: { tutorialDone: true, run: FIFTH_LEVEL },
      boot: { seed: 11 },
    });
    await page.addInitScript(() => {
      const gain = Reflect.get(AudioContext.prototype, 'createGain');
      Object.defineProperty(AudioContext.prototype, 'createGain', {
        value(this: AudioContext) {
          Reflect.set(window, 'menuOutput', this);
          return Reflect.apply(gain, this, []);
        },
      });
    });
    let release = () => {};
    const blocked = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(SESSION, async (route) => {
      await blocked;
      await route.continue();
    });
    await page.goto('/');
    const entry = page.waitForRequest(SESSION);
    try {
      await page.getByRole('button', { name: /Keep kicking/ }).tap();
      await entry;
      await page.waitForFunction(() => {
        const output: unknown = Reflect.get(window, 'menuOutput');
        return output instanceof AudioContext && output.state === 'running';
      });
      await page.evaluate(async () => {
        const output: unknown = Reflect.get(window, 'menuOutput');
        if (!(output instanceof AudioContext))
          throw new Error('No title output');
        const heard = new Promise<void>((resolve) => {
          output.addEventListener('statechange', () => resolve(), {
            once: true,
          });
        });
        await output.suspend();
        await heard;
      });
    } finally {
      release();
    }
    const resume = page.getByRole('button', { name: 'Back to the violence' });
    await expect(resume).toBeVisible();
    expect(await page.evaluate(() => window.__kiln?.log().end)).toBe(0);
    await resume.tap();
    await runPlaying(page);
    await page.waitForFunction(() => (window.__kiln?.log().end ?? 0) >= 12);
    expect((await furyState(page)).stop).toBe(4);
    await expect(resume).toHaveCount(0);
  },
);

async function missArena(page: Page) {
  const keep = page.getByRole('button', { name: /Keep kicking.*level 5/ });
  await expect(keep).toBeVisible();
  const before = await storedFury(page);
  await keep.click();
  const retry = page.getByRole('button', { name: 'Try again', exact: true });
  await expect(retry).toBeFocused();
  expect(await storedFury(page)).toBe(before);
  return { keep, before };
}

for (const [name, module] of [
  ['session', SESSION],
  ['scenery', /\/assets\/attractions-[\w-]+\.js(?:\?|$)/],
  ['touring players', /\/assets\/roadshow-[\w-]+\.js(?:\?|$)/],
  ['boss', /\/assets\/company-[\w-]+\.js(?:\?|$)/],
  ['fight screen', /\/assets\/arena-[\w-]+\.(?:css|js)(?:\?|$)/],
] as const) {
  test(`one lost ${name} download can retry the selected checkpoint and open a styled pause menu without a second title`, async ({
    page,
    context,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (failure) => errors.push(failure.message));
    await prepare(context, {
      save: { tutorialDone: true, run: FIFTH_LEVEL },
      boot: { hold: true },
    });
    let offline = true;
    await page.route(module, (route) =>
      offline ? route.abort('failed') : route.continue(),
    );
    await page.goto('/');
    await missArena(page);
    offline = false;
    await page.keyboard.press('Enter');
    await runPlaying(page);
    await seekTick(page, 5);
    expect((await furyState(page)).checkpoint).toEqual(FIFTH_LEVEL);
    await expect(page.locator('.fury-canvas canvas')).toHaveCount(1);
    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(page.locator('.fury-timeout')).toHaveCSS('display', 'grid');
    await page.getByRole('button', { name: 'Back to the violence' }).click();
    await runPlaying(page);
    expect(errors).toEqual([]);
  });
}

for (const [name, module] of [
  ['physics', /\/assets\/options-[\w-]+\.js/],
  ['graphics', DRAW],
  ['combat', /\/assets\/combat-[\w-]+\.js/],
] as const) {
  test(`a shared ${name} module still missing on retry offers a manual reload and keeps the checkpoint offline`, async ({
    page,
  }) => {
    let offline = true;
    const pages: string[] = [];
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('domcontentloaded', () => {
      if (page.url() !== 'about:blank') pages.push(page.url());
    });
    await page.addInitScript(() => {
      window.__kilnBoot = { hold: true };
    });
    await page.route(module, (route) =>
      offline ? route.abort('failed') : route.continue(),
    );
    await openSavedTitle(page, {
      ...defaultFurySave(),
      tutorialDone: true,
      run: FIFTH_LEVEL,
    });
    const { keep, before } = await missArena(page);
    await page.keyboard.press('Enter');
    const reload = page.getByRole('button', {
      name: 'Reload game',
      exact: true,
    });
    await expect(reload).toBeFocused();
    await page.context().setOffline(true);
    await reload.click();
    await expect(page.getByRole('alert')).toContainText('Still offline');
    await expect(reload).toBeFocused();
    expect(pages).toHaveLength(1);
    expect(await storedFury(page)).toBe(before);
    offline = false;
    await page.context().setOffline(false);
    await page.keyboard.press('Enter');
    await expect(keep).toBeVisible();
    expect(pages).toEqual([page.url(), page.url()]);
    expect(await storedFury(page)).toBe(before);
    await keep.click();
    await runPlaying(page);
    await seekTick(page, 4);
    expect((await furyState(page)).checkpoint).toEqual(FIFTH_LEVEL);
    expect(errors).toEqual([]);
  });
}

for (const [late, shared, count] of [
  ['world', 'options', 2],
  ['session', 'options', 2],
  ['company', 'debris', 3],
  ['attractions', 'debris', 3],
  ['session', 'debris', 3],
] as const) {
  test(`a late ${late} failure finishes with its siblings before Retry can inherit a stale ${shared} request`, async ({
    page,
    context,
  }) => {
    await prepare(context, {
      save: { tutorialDone: true, run: FIFTH_LEVEL },
      boot: { hold: true },
    });
    await page.addInitScript(() => {
      let total = 0;
      window.addEventListener('vite:preloadError', () =>
        Reflect.set(window, 'misses', ++total),
      );
    });
    let release = () => {};
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    const held = new RegExp('/assets/' + late + '-[\\w-]+\\.js$');
    await page.route(held, async (route) => {
      await pending;
      await route.continue();
    });
    const dependency = new RegExp('/assets/' + shared + '-[\\w-]+\\.js');
    await page.route(dependency, (route) => route.abort('failed'));
    await page.goto('/');
    const keep = page.getByRole('button', { name: /Keep kicking.*level 5/ });
    await expect(keep).toBeVisible();
    const before = await storedFury(page);
    expect(JSON.parse(before ?? '{}')).toMatchObject({
      data: { run: FIFTH_LEVEL },
    });
    const retry = page.getByRole('button', { name: 'Try again', exact: true });
    try {
      await keep.click();
      await expect
        .poll(() => page.evaluate(() => Reflect.get(window, 'misses')))
        .toBe(count - 1);
      await expect(retry).toHaveCount(0);
    } finally {
      release();
    }
    await expect(retry).toBeFocused();
    expect(await page.evaluate(() => Reflect.get(window, 'misses'))).toBe(
      count,
    );
    await page.keyboard.press('Enter');
    await expect(
      page.getByRole('button', { name: 'Reload game', exact: true }),
    ).toBeFocused();
    expect(await storedFury(page)).toBe(before);
  });
}
