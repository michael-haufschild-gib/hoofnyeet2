import { test } from '@playwright/test';
import {
  callFury,
  expect,
  furyState,
  picturesLoaded,
  prepare,
  prepareDoubles,
  readInventory,
  runPlaying,
  seekTick,
  startRun,
  unlisted,
  watch,
} from './fury-fixtures';
import {
  applied,
  stampHeldInputs,
  canvases,
  freezePressing,
  layoutOf,
  mediaRequests,
  effectStarts,
  musicDrift,
  noteStarts,
  simMoved,
  simTime,
  stillPath,
  unversioned,
} from './fury-probes';

/** A player past the tutorial's two training waves. */
const RETURNING = { tutorialDone: true, runs: 3 };

/**
 * How far the music may part from the run at a frame: 0.1 s, about where a
 * listener hears the beat and the kicks part, plus a tick at 120 Hz.
 * games/fury/src/audio/music.ts#FuryMusic puts the track back long before.
 */
const MUSIC_SLACK_S = 0.1 + 1 / 120;

/**
 * The run is held at its start while the keys and the pointer go in, so no
 * time passes in it until `release` hands it the page's frames. From there a
 * pony that stands still is dead in about 8 s; the pause comes first, and
 * a kick after it sounds on the running device again. The
 * save was stored by an earlier build under its old key: the title reads
 * it, and the run banks into the new one, leaving the old key alone.
 */
test('a returning player kicks, pauses, kicks with sound again, dies, reads the results and goes again on one canvas, with no errors and only inventoried requests', async ({
  page,
  context,
  baseURL,
}) => {
  await prepare(context, { save: RETURNING, boot: { hold: true } });
  await noteStarts(context);
  const trouble = watch(page, new URL(baseURL ?? '').origin);
  const media = mediaRequests(page);
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Hind Legs of Fury' }),
  ).toBeVisible();
  // Leaving a screen aborts its unloaded images, which Firefox reports as failed.
  await picturesLoaded(page);
  await startRun(page);
  const canvas = page.locator('.fury-canvas canvas');
  await expect(canvas).toBeVisible();
  await page.evaluate(() => {
    Reflect.set(
      window,
      '__canvas',
      document.querySelector('.fury-canvas canvas'),
    );
  });

  const box = await canvas.boundingBox();
  if (!box) throw new Error('the canvas is not on screen');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('KeyD');
  await page.mouse.click(box.x + box.width / 4, box.y + box.height / 2);
  expect(await simTime(page)).toBe(0);
  await seekTick(page, 4);
  expect(await applied(page)).toEqual(['L', 'R', 'L']);
  expect((await furyState(page)).pony.lastKick.at).toBeGreaterThan(0);

  const pause = page.getByRole('button', { name: 'Pause' });
  await callFury(page, 'release');
  await pause.click();
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
  expect(
    (await furyState(page)).phase,
    'the run died before the pause',
  ).not.toBe('dead');
  await expect.poll(() => simMoved(page)).toBe(0);
  const held = await simTime(page);
  await page.getByRole('button', { name: 'Back to the violence' }).click();
  await expect.poll(() => simTime(page)).toBeGreaterThan(held);
  const heard = (await effectStarts(page)).length;
  await page.keyboard.press('KeyA');
  await expect
    .poll(async () => (await effectStarts(page)).slice(heard))
    .toContain('running');

  const results = page.getByRole('region', { name: 'Results' });
  await expect(results).toBeVisible({ timeout: 45_000 });
  await expect(results.getByText(/Killed by /)).toBeVisible();
  await picturesLoaded(page);
  await results.getByRole('button', { name: /^Again/ }).click();
  await expect(results).toBeHidden();
  await runPlaying(page);
  await expect.poll(() => simTime(page)).toBeGreaterThan(0);
  expect((await furyState(page)).stop).toBe(0);
  expect(await canvases(page)).toEqual({ count: 1, same: true });

  const stored = await page.evaluate(() => ({
    old: localStorage.getItem('hoof-and-yeet:fury:v1'),
    now: localStorage.getItem('hoof-and-yeet:fury'),
  }));
  expect(JSON.parse(stored.old ?? '{}').runs).toBe(3);
  expect(JSON.parse(stored.now ?? '{}')).toMatchObject({
    version: 20,
    data: { runs: 4, tutorialDone: true },
  });

  expect(trouble.console).toEqual([]);
  expect(trouble.errors).toEqual([]);
  expect(trouble.failed).toEqual([]);
  expect(trouble.foreign).toEqual([]);
  expect(unlisted(trouble.paths, readInventory())).toEqual([]);
  expect(media.size).toBeGreaterThan(0);
  expect(unversioned(media)).toEqual([]);
});

/**
 * Fury is a button masher: every press counts, on its own leg, at once.
 * Forty presses alternate A and D 70 ms apart, so each leg is pressed every
 * 140 ms, past its whiff lock. A page script presses them, so they are 70
 * ms apart however slow the test's round trips to a loaded browser are (at
 * one press per round trip the pony died before the fortieth), and samples
 * the state after every frame the host draws. Each press is followed to the
 * tick the log applied it at, which must show, with the pony's kick from
 * it (or from a later press both reached in one frame), within the first
 * three frames drawn after the press or within 50 ms of it: the next frame
 * steps the tick after the press's own time; a frame whose time was read
 * just before the press (Chromium's) adds one, and a display faster than
 * the sim's 120 Hz a few, all within 50 ms. Frames, not milliseconds
 * alone, as three browsers in parallel on a loaded laptop draw at 30 fps
 * or less.
 */
test('every one of forty alternating key presses 70 ms apart lands in order and kicks within three frames or 50 ms of the press', async ({
  page,
  context,
}) => {
  await prepare(context, { save: RETURNING });
  await page.goto('/');
  await startRun(page);
  await page.evaluate(async () => {
    const handle = window.__kiln;
    /** Press times, and after each frame: when, the tick reached, the last kick's time and side. */
    const mash: { presses: number[]; samples: number[][] } = {
      presses: [],
      samples: [],
    };
    Reflect.set(window, '__mash', mash);
    const sample = () => {
      const s: unknown = handle?.state();
      const kick: unknown = Reflect.get(
        Object(Reflect.get(Object(s), 'pony')),
        'lastKick',
      );
      mash.samples.push([
        performance.now(),
        Number(Reflect.get(Object(s), 'step')),
        Number(Reflect.get(Object(kick), 'at')),
        Number(Reflect.get(Object(kick), 'side')),
      ]);
    };
    const loop = () =>
      requestAnimationFrame(() =>
        setTimeout(() => {
          sample();
          loop();
        }, 0),
      );
    loop();
    for (let press = 0; press < 40; press += 1) {
      const [code, key] = press % 2 === 0 ? ['KeyA', 'a'] : ['KeyD', 'd'];
      mash.presses.push(performance.now());
      window.dispatchEvent(new KeyboardEvent('keydown', { code, key }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code, key }));
      await new Promise((next) => setTimeout(next, 70));
    }
  });
  const read = () =>
    page.evaluate(() => {
      const mash: unknown = Reflect.get(window, '__mash');
      const samples: number[][] = Array.from(
        Reflect.get(Object(mash), 'samples') ?? [],
      );
      const presses: number[] = Array.from(
        Reflect.get(Object(mash), 'presses') ?? [],
      );
      const inputs = window.__kiln?.log().inputs ?? [];
      return { presses, samples, inputs };
    });
  await expect
    .poll(async () => {
      const { samples, inputs } = await read();
      return (
        inputs.length === 40 &&
        Number(samples.at(-1)?.[1]) >= Number(inputs[39]?.[0])
      );
    })
    .toBe(true);
  const { presses, samples, inputs } = await read();
  expect(presses).toHaveLength(40);
  expect(inputs.map(([, action]) => action)).toEqual(
    Array.from({ length: 40 }, (_, i) => (i % 2 === 0 ? 'L' : 'R')),
  );
  const late = inputs.flatMap(([tick, action], i) => {
    const after = samples.filter(([at]) => Number(at) > Number(presses[i]));
    const frames = after.findIndex(([, step]) => Number(step) >= tick) + 1;
    const [at = 0, , kickAt = -1, side = 0] = after[frames - 1] ?? [];
    const waited = at - Number(presses[i]);
    const own = Math.abs(kickAt - tick / 120) < 1e-6;
    const kicked = own
      ? side === (action === 'L' ? -1 : 1)
      : kickAt > tick / 120;
    const prompt = frames >= 1 && (frames <= 3 || waited < 50);
    return kicked && prompt ? [] : [{ press: i, frames, waited, kicked }];
  });
  expect(late).toEqual([]);
});

/**
 * One renderer for the page: starting the level over replaces the sim and
 * the views, never the canvas, the WebGL context or the run's handle.
 */
test('starting the level over twenty times from the pause menu keeps one canvas, one handle and a level at its start', async ({
  page,
  context,
}) => {
  await prepare(context, { save: RETURNING, boot: { hold: true } });
  await page.goto('/');
  await startRun(page);
  await page.evaluate(() => {
    Reflect.set(
      window,
      '__canvas',
      document.querySelector('.fury-canvas canvas'),
    );
    Reflect.set(window, '__handle', window.__kiln);
  });
  for (let again = 0; again < 20; again += 1) {
    await seekTick(page, 6);
    await page.getByRole('button', { name: 'Pause' }).click();
    await page.getByRole('button', { name: 'Start this level over' }).click();
    await runPlaying(page);
    expect((await furyState(page)).step).toBe(0);
  }
  await seekTick(page, 6);
  expect(await canvases(page)).toEqual({ count: 1, same: true });
  expect(
    await page.evaluate(
      () => window.__kiln === Reflect.get(window, '__handle'),
    ),
  ).toBe(true);
});

/**
 * Fury is a button masher and never pauses itself while its page shows:
 * the window losing focus changes nothing, and the host skips the time of
 * a frame over 0.25 s but keeps the presses made in it, on the first tick
 * after it. The music keeps a clock of its own on the run's audio device:
 * each running frame puts it and the track back on the run's time once
 * they part, at a level's start and after a skip alike, so the drift a
 * frame reads stays within MUSIC_SLACK_S.
 */
test('a window blur and a 450 ms freeze never pause the run, the keys pressed during the freeze kick on the first tick after it, and the music stays within 0.11 s of the run', async ({
  page,
  context,
}) => {
  await prepare(context, { save: RETURNING });
  await page.goto('/');
  await startRun(page);
  await expect.poll(() => simTime(page)).toBeGreaterThan(1);
  expect(Math.abs(await musicDrift(page))).toBeLessThanOrEqual(MUSIC_SLACK_S);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  const blurred = await simTime(page);
  await expect.poll(() => simTime(page)).toBeGreaterThan(blurred + 0.2);
  const hitch = await freezePressing(page, 450);
  const first = hitch.tick + 1;
  await expect
    .poll(() => page.evaluate(() => window.__kiln?.log().inputs))
    .toEqual([
      [first, 'L'],
      [first, 'R'],
    ]);
  expect(await page.evaluate(() => window.__kiln?.dropped())).toBe(
    hitch.dropped,
  );
  await expect.poll(() => simTime(page)).toBeGreaterThan(first / 120 + 0.5);
  expect(Math.abs(await musicDrift(page))).toBeLessThanOrEqual(MUSIC_SLACK_S);
  expect(await page.evaluate(() => window.__kiln?.run.status.get().kind)).toBe(
    'running',
  );
});

/**
 * The layout follows the platform's viewport: turning a phone from
 * landscape to portrait moves the pads into the bottom panel and the
 * canvas to the new size, with no reload.
 */
test('turning the viewport from landscape to portrait lays the playfield and the pads out anew on the same canvas', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await prepareDoubles(context);
  await page.goto('/');
  await startRun(page, 'Keep kicking');
  await stampHeldInputs(page);
  await seekTick(page, 2);
  const wide = await layoutOf(page);
  expect(wide).toMatchObject({ width: 844, height: 390, portrait: false });
  for (const [i, x] of [88, 243, 602, 755].entries()) {
    await page.mouse.click(x, 347);
    await seekTick(page, 10 + i * 8);
  }
  expect(await applied(page)).toEqual(['L', 'P', 'sDown', 'sUp', 'R']);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => layoutOf(page))
    .toMatchObject({
      width: 390,
      height: 844,
      portrait: true,
    });
  await seekTick(page, 36);
  const tall = await layoutOf(page);
  expect(tall?.play).toBe(591);
  const canvas = await page.locator('.fury-canvas canvas').boundingBox();
  expect(canvas).toMatchObject({ width: 390, height: 844 });
  for (const [i, [x, y]] of (
    [
      [300, 660],
      [90, 660],
      [90, 800],
      [300, 800],
    ] as const
  ).entries()) {
    await page.mouse.click(x, y);
    await seekTick(page, 44 + i * 8);
  }
  expect(await applied(page)).toEqual([
    'L',
    'P',
    'sDown',
    'sUp',
    'R',
    'R',
    'L',
    'P',
    'sDown',
    'sUp',
  ]);
  const path = stillPath('controls', test.info().project.name, 'portrait');
  if (path) await page.screenshot({ path });
});

/**
 * Pictures are held until the title is on screen, as on a slow network. A
 * title that renders in slices (React's lazy() retry) makes Firefox abort and
 * refetch each picture still in flight when it commits; see apps/web/src/main.tsx.
 */
test('pictures that arrive after the title is on screen load on their first request', async ({
  page,
  context,
  baseURL,
}) => {
  await prepare(context, { save: { tutorialDone: true, runs: 3 } });
  const trouble = watch(page, new URL(baseURL ?? '').origin);
  let release = () => {};
  const arrived = new Promise<void>((done) => {
    release = done;
  });
  await page.route(/\/(?:art|arcade)\//, async (route) => {
    await arrived;
    await route.continue();
  });
  await page.goto('/');
  await expect(
    page.getByRole('button', { name: 'Start kicking' }),
  ).toBeVisible();
  release();
  await picturesLoaded(page);
  expect(trouble.failed).toEqual([]);
  expect(trouble.errors).toEqual([]);
});
