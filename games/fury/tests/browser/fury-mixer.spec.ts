import { test, type Page } from '@playwright/test';
import { FURY_SAVE } from '../../src/save/save';
import {
  expect,
  FIFTH_LEVEL,
  furyState,
  prepare,
  runPlaying,
  seekTick,
  startRun,
  type Setup,
} from './fury-fixtures';

/** Watch real Web Audio sources upstream of the fixture's silent output. */
async function listen(page: Page, setup: Setup = {}, delayTheme = false) {
  await prepare(page.context(), { boot: { hold: true, seed: 11 }, ...setup });
  await page.addInitScript((holdTitle) => {
    const sources: AudioBufferSourceNode[] = [];
    const decoded = new WeakSet<AudioBuffer>();
    const decode = Reflect.get(BaseAudioContext.prototype, 'decodeAudioData');
    let unrecorded = 0;
    Object.defineProperty(BaseAudioContext.prototype, 'decodeAudioData', {
      async value(
        this: BaseAudioContext,
        ...args: Parameters<BaseAudioContext['decodeAudioData']>
      ) {
        const recording = await Reflect.apply(decode, this, args);
        if (holdTitle && Math.round(recording.duration) === 42) {
          await new Promise<void>((resolve) =>
            Reflect.set(window, 'finishTitleDecode', resolve),
          );
        }
        decoded.add(recording);
        return recording;
      },
    });
    const tone = Reflect.get(OscillatorNode.prototype, 'start');
    Object.defineProperty(OscillatorNode.prototype, 'start', {
      value(this: OscillatorNode, ...args: number[]) {
        if (this.context instanceof AudioContext) unrecorded++;
        return Reflect.apply(tone, this, args);
      },
    });
    const finished = new Set<AudioBufferSourceNode>();
    const start: unknown = Reflect.get(
      AudioBufferSourceNode.prototype,
      'start',
    );
    if (typeof start !== 'function')
      throw new Error('Missing native audio start');
    Object.defineProperty(AudioBufferSourceNode.prototype, 'start', {
      value(this: AudioBufferSourceNode, ...args: number[]) {
        if (this.context instanceof AudioContext) {
          if (!this.buffer || !decoded.has(this.buffer)) unrecorded++;
          sources.push(this);
          this.addEventListener('ended', () => finished.add(this));
        }
        return Reflect.apply(start, this, args);
      },
    });
    const pops = () =>
      sources.filter(
        (s) =>
          !s.loop &&
          s.playbackRate.value === 1.125 &&
          (s.buffer?.duration ?? 0) < 0.6,
      );
    Object.defineProperty(window, 'lastPop', {
      value: () => {
        const all = pops();
        const last = all.at(-1);
        return last && [all.length, finished.has(last), last.context.state];
      },
    });
    Object.defineProperty(window, 'heard', {
      value: () => ({
        pops: pops().length,
        loops: sources
          .filter((s) => s.loop && !finished.has(s))
          .map((s) => Math.round(s.loopEnd - s.loopStart)),
        devices: new Set(sources.map((s) => s.context)).size,
        unrecorded,
      }),
    });
  }, delayTheme);
  await page.goto('/');
  await expect(
    page.getByRole('button', {
      name: setup.save?.run ? 'Keep kicking' : 'Start kicking',
    }),
  ).toBeVisible();
}

function heard(page: Page) {
  return page.evaluate(
    (): {
      pops: number;
      loops: number[];
      devices: number;
      unrecorded: number;
    } => {
      const read: unknown = Reflect.get(window, 'heard');
      if (typeof read !== 'function') throw new Error('No audio probe');
      return read();
    },
  );
}

function saved(page: Page) {
  return page.evaluate((key) => localStorage.getItem(key), FURY_SAVE.key);
}

function button(page: Page, name: string | RegExp) {
  return page.getByRole('button', { name, exact: true });
}

/** The title may open locked even when a player chose music. */
async function activate(page: Page) {
  const before = await saved(page);
  await button(page, 'Controls').click();
  await button(page, 'Back').press('Enter');
  await expect(button(page, 'Music on')).toBeVisible();
  await expect
    .poll(() => heard(page))
    .toEqual({ pops: 2, loops: [42], devices: 1, unrecorded: 0 });
  expect(await saved(page)).toBe(before);
}

test('Continue previews the saved Moon during title decode and never starts the late title loop', async ({
  page,
}) => {
  const opening: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path === '/audio/moon.mp3' || path === '/art/sprites/torso.webp')
      opening.push(path);
  });
  await listen(
    page,
    {
      save: { run: FIFTH_LEVEL, tutorialDone: true },
      boot: { seed: FIFTH_LEVEL.seed },
    },
    true,
  );
  await button(page, 'Controls').click();
  await button(page, 'Back').press('Enter');
  await page.waitForFunction(() => Reflect.has(window, 'finishTitleDecode'));
  const before = await saved(page);
  try {
    await expect
      .poll(() => [...opening].sort())
      .toEqual(['/art/sprites/torso.webp', '/audio/moon.mp3']);
    expect((await heard(page)).loops).toEqual([]);
    expect(await saved(page)).toBe(before);
    await startRun(page, 'Keep kicking');
  } finally {
    await page.evaluate(() => {
      const finish: unknown = Reflect.get(window, 'finishTitleDecode');
      if (typeof finish !== 'function') throw new Error('No held decoder');
      finish();
    });
  }
  await expect
    .poll(() => heard(page))
    .toMatchObject({ loops: [30], unrecorded: 0 });
  expect((await furyState(page)).checkpoint.stop).toBe(4);
  expect(opening.sort()).toEqual([
    '/art/sprites/torso.webp',
    '/audio/moon.mp3',
  ]);
});

test('title controls, keyboard Play and the paused guide each click once and the title yields to the level and returns on quit', async ({
  page,
}) => {
  await listen(page, { save: { tutorialDone: true }, boot: { seed: 11 } });
  await activate(page);
  await button(page, 'Start kicking').click();
  await button(page, 'From start').click();
  await button(page, 'Play').press('Enter');
  await runPlaying(page);
  await expect
    .poll(() => heard(page))
    .toEqual({ pops: 5, loops: [30], devices: 1, unrecorded: 0 });
  await button(page, 'Pause').click();
  await expect
    .poll(() => heard(page))
    .toEqual({ pops: 6, loops: [], devices: 1, unrecorded: 0 });
  const frozen = (await furyState(page)).step;
  await button(page, 'Controls').click();
  await button(page, 'Back').click();
  expect((await furyState(page)).step).toBe(frozen);
  await button(page, 'Back to the violence').click();
  await expect
    .poll(() => heard(page))
    .toEqual({ pops: 9, loops: [30], devices: 1, unrecorded: 0 });
  await button(page, 'Pause').click();
  await button(page, 'Flee to the title').click();
  await expect
    .poll(() => heard(page))
    .toEqual({ pops: 11, loops: [42], devices: 1, unrecorded: 0 });
});

test('a saved sound mute suppresses button pops until enabled and a music mute returns to the title off', async ({
  page,
}) => {
  await listen(page, { save: { effects: false } });
  await button(page, 'Controls').click();
  await button(page, 'Back').click();
  await expect(button(page, 'Sound off')).toBeVisible();
  await expect
    .poll(() => heard(page))
    .toEqual({ pops: 0, loops: [42], devices: 1, unrecorded: 0 });
  await button(page, 'Sound off').click();
  await button(page, 'Music on').click();
  await expect
    .poll(() => heard(page))
    .toEqual({ pops: 2, loops: [], devices: 1, unrecorded: 0 });
  await startRun(page);
  await button(page, 'Pause').click();
  await button(page, 'Flee to the title').click();
  await expect(button(page, 'Sound on')).toBeVisible();
  await expect(button(page, 'Music off')).toBeVisible();
  await expect
    .poll(() => heard(page))
    .toEqual({ pops: 7, loops: [], devices: 1, unrecorded: 0 });
});

test('a missing theme reports unavailable and a new game can still load its own loop', async ({
  page,
}) => {
  await page.route(/\/audio\/barn-burner\.mp3(?:\?|$)/, (route) =>
    route.fulfill({ status: 404 }),
  );
  await listen(page, { save: { tutorialDone: true }, boot: { seed: 11 } });
  await button(page, 'Controls').click();
  await button(page, 'Back').click();
  await expect(button(page, 'Music unavailable')).toBeVisible();
  await expect(button(page, 'Sound on')).toBeVisible();
  await startRun(page);
  await expect
    .poll(async () => (await furyState(page)).step)
    .toBeGreaterThanOrEqual(90);
  await expect
    .poll(() => heard(page))
    .toEqual({ pops: 5, loops: [30], devices: 1, unrecorded: 0 });
});

const touch = test.extend({
  hasTouch: true,
  viewport: { width: 390, height: 844 },
});

touch(
  'a first tap on the title mixer respects the state shown on contact even if the browser unlocks before release',
  async ({ page }) => {
    // Firefox can allow autoplay during the locator's actionability checks.
    // Sample before the host's capture listener can wake the audio device.
    await page.addInitScript(() => {
      window.addEventListener(
        'pointerdown',
        ({ target }) => {
          if (target instanceof Element)
            Reflect.set(
              window,
              'mixerContact',
              target.closest('button')?.dataset.state,
            );
        },
        { capture: true, once: true },
      );
    });
    await listen(page);
    const sound = button(page, /Sound (on|tap to enable)/);
    await expect(sound).toBeVisible();
    const before = await saved(page);
    await sound.tap();
    const contact: unknown = await page.evaluate(() =>
      Reflect.get(window, 'mixerContact'),
    );
    if (contact === 'tap') {
      await expect(button(page, 'Sound on')).toBeVisible();
      expect(await saved(page)).toBe(before);
      await button(page, 'Sound on').tap();
    } else {
      // Autoplay already succeeded. A requested channel may still be decoding its first pop.
      expect(['loading', 'on']).toContain(contact);
    }
    await expect(button(page, 'Sound off')).toBeVisible();
    expect(JSON.parse((await saved(page)) ?? '{}')).toMatchObject({
      data: { effects: false },
    });
    await button(page, 'Sound off').tap();
    await expect(button(page, 'Sound on')).toBeVisible();
    expect(JSON.parse((await saved(page)) ?? '{}')).toMatchObject({
      data: { effects: true },
    });
    await expect.poll(async () => (await heard(page)).loops).toEqual([42]);
  },
);

touch(
  'Play from a fresh touch visit enables sound without turning pad hits into menu presses',
  async ({ page }) => {
    await listen(page, { save: { tutorialDone: true } });
    await button(page, 'Start kicking').tap();
    await button(page, 'From start').tap();
    await runPlaying(page);
    await seekTick(page, 205);
    await expect
      .poll(() => heard(page))
      .toEqual({ pops: 2, loops: [30], devices: 1, unrecorded: 0 });
    await page.touchscreen.tap(55, 715);
    await page.touchscreen.tap(340, 715);
    await page.touchscreen.tap(195, 799);
    await seekTick(page, 209);
    expect((await heard(page)).pops).toBe(2);
    await button(page, 'Pause').tap();
    await button(page, 'Flee to the title').tap();
    await expect
      .poll(() => heard(page))
      .toEqual({ pops: 4, loops: [42], devices: 1, unrecorded: 0 });
  },
);

test('the paused fight sleeps after each button finishes and keeps the device running after Resume', async ({
  page,
}) => {
  await listen(page, {
    save: { tutorialDone: true },
    boot: { seed: 11 },
    audio: 'zero-gain',
  });
  // A fight can run on page time before Firefox unlocks audio. Start the
  // device with a real gesture off the buttons before testing its sleep.
  await page.getByRole('heading', { name: 'Hind Legs of Fury' }).click();
  await expect(button(page, 'Sound on')).toBeVisible();
  await startRun(page);
  const before = 3; // Start kicking, From start and the desktop guide's Play.
  await expect
    .poll(() => heard(page))
    .toEqual({ pops: before, loops: [30], devices: 1, unrecorded: 0 });
  const last = () =>
    page.evaluate(() => {
      const read: unknown = Reflect.get(window, 'lastPop');
      if (typeof read !== 'function') throw new Error('No button probe');
      const observed: unknown = read();
      return observed;
    });
  for (const [i, name] of ['Pause', 'Controls', 'Back'].entries()) {
    await button(page, name).click();
    await expect.poll(last).toEqual([before + i + 1, true, 'suspended']);
  }
  await button(page, 'Back to the violence').click();
  await runPlaying(page);
  await expect.poll(last).toEqual([before + 4, true, 'running']);
});
