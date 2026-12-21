import { expect, type Page, test } from '@playwright/test';

/** Opens the audio/onsets fixture in the e2e harness; throws unless it mounted. */
async function openOnsets(page: Page): Promise<void> {
  await page.goto('/tooling/e2e/harness.html?fixture=audio%2Fonsets');
  await expect(page.locator('html')).toHaveAttribute('data-harness', 'ready');
}

/** The onsets fixture's `name` run in the page on JSON `args`, as the harness's call() resolves it. */
async function render(
  page: Page,
  name: string,
  ...args: unknown[]
): Promise<unknown> {
  const harness = await page.waitForFunction(() =>
    Reflect.get(window, '__kilnHarness'),
  );
  return harness.evaluate(
    (h, [method, given]) =>
      Reflect.apply(Reflect.get(h, 'call'), h, [method, given]),
    [name, args] as const,
  );
}

/** One beat-1 render as the fixture reports it. */
interface Beat {
  decodedLength: number;
  sampleRate: number;
  leadMs: number;
  latencyMs: number;
  musicOnsetMs: number;
  errorMs: number;
}

/** The clicks of one 20-loop render: each one's error in frames, and the chain delay the applier made good. */
interface Seam {
  errors: number[];
  latencyFrames: number;
}

/** A late join's next two seams, each one's error in frames. */
interface Late {
  first: number;
  second: number;
}

/**
 * Where each file's first transient sits in its music, in ms after the
 * music's first sample: a property of the file, so a lead taken wrongly
 * (a tag-blind decode read as gapless) moves it by the 25 ms delay.
 */
const MUSIC_ONSET_MS = { farm: 27.77, coin: 1.21 } as const;

test('a refused recording rate preserves the first beat through desktop and compact mobile device decodes', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(OfflineAudioContext.prototype, 'decodeAudioData', {
      configurable: true,
      value(this: OfflineAudioContext, data: ArrayBuffer) {
        if (this.sampleRate !== 22_050 && this.sampleRate !== 44_100)
          return BaseAudioContext.prototype.decodeAudioData.call(this, data);
        document.documentElement.dataset.refused = String(this.sampleRate);
        structuredClone(data, { transfer: [data] });
        return Promise.reject(new Error('Unsupported recording rate'));
      },
    });
  });
  await openOnsets(page);
  const beat = (await render(page, 'beat', 'coin', 1)) as Beat;
  await expect(page.locator('html')).toHaveAttribute('data-refused', '22050');
  expect(beat.sampleRate).toBe(48_000);
  for (const [track, hardware, expected] of [
    ['coin', 48_000, 24_000],
    ['coin', 96_000, 24_000],
    ['farm', 96_000, 48_000],
  ] as const) {
    const mobile = (await render(page, 'beat', track, 1.2, hardware)) as Beat;
    expect(mobile.sampleRate).toBe(expected);
    expect(Math.abs(mobile.errorMs)).toBeLessThanOrEqual(1);
    expect(
      Math.abs(mobile.musicOnsetMs - MUSIC_ONSET_MS[track]),
    ).toBeLessThanOrEqual(1);
  }
  await expect(page.locator('html')).toHaveAttribute('data-refused', '44100');
  expect(Math.abs(beat.errorMs)).toBeLessThanOrEqual(1);
  expect(Math.abs(beat.musicOnsetMs - MUSIC_ONSET_MS.coin)).toBeLessThanOrEqual(
    1,
  );
});

test('planMusic on the engine decode puts the first beat of farm and coin within 1 ms of sim zero at rates 1 and 1.2, gapless or tag-blind', async ({
  page,
}) => {
  await openOnsets(page);
  const seen: Record<string, Beat> = {};
  for (const track of ['farm', 'coin'] as const)
    for (const rate of [1, 1.2]) {
      const beat = (await render(page, 'beat', track, rate)) as Beat;
      seen[`${track}@${rate}`] = beat;
      expect.soft(beat.sampleRate).toBe(track === 'coin' ? 22_050 : 48_000);
      expect.soft(Math.abs(beat.errorMs)).toBeLessThanOrEqual(1);
      expect
        .soft(Math.abs(beat.musicOnsetMs - MUSIC_ONSET_MS[track]))
        .toBeLessThanOrEqual(1);
    }
  test
    .info()
    .annotations.push({ type: 'beats', description: JSON.stringify(seen) });
});

/**
 * Frames per loop a track at `rate` drifts from the grid in an engine that
 * plays rate r at 48000 / trunc(48000 / r), as Firefox's resampler does (it
 * takes whole input rates): 0 at 1 and 1.2, -0.143 at 1.05.
 */
function wholeRateDrift(rate: number): number {
  const played = 48_000 / Math.trunc(48_000 / rate);
  return 0.5 * 48_000 * (1 / played - 1 / rate);
}

test('a planned track loops 20 times at each rate Fury plays, every seam within 1 frame of the grid, drifting only by what Firefox whole-rate resampling predicts', async ({
  page,
  browserName,
}) => {
  await openOnsets(page);
  const seen: Record<string, Seam> = {};
  for (const rate of [1, 1.05, 1.1, 1.15, 1.2]) {
    const seam = (await render(page, 'seam', rate)) as Seam;
    seen[String(rate)] = seam;
    const drift = browserName === 'firefox' ? wholeRateDrift(rate) : 0;
    const onGrid = seam.errors.map((e, n) => e - n * drift);
    expect.soft(onGrid.filter((e) => Math.abs(e) <= 1).length).toBe(20);
    expect
      .soft(Math.max(...onGrid) - Math.min(...onGrid))
      .toBeLessThanOrEqual(1);
  }
  test
    .info()
    .annotations.push({ type: 'seams', description: JSON.stringify(seen) });
});

test('a track joined late, by planMusic at the sim time heard or by the applier for a start already past, lands the next beat 1 within 1 frame', async ({
  page,
}) => {
  await openOnsets(page);
  const seen: Record<string, Late> = {};
  for (const how of ['plan', 'past'] as const)
    for (const rate of [1, 1.2]) {
      const late = (await render(page, 'late', rate, how)) as Late;
      seen[`${how}@${rate}`] = late;
      expect.soft(Math.abs(late.first)).toBeLessThanOrEqual(1);
      expect.soft(Math.abs(late.second)).toBeLessThanOrEqual(1);
    }
  test.info().annotations.push({
    type: 'late joins',
    description: JSON.stringify(seen),
  });
});

test('Meat Copter starts on cue, fades with output permission and keeps its full release on pause, mute, stop and voice stealing', async ({
  page,
}) => {
  await openOnsets(page);
  const edge = (await render(page, 'blade')) as {
    overlap: { peak: number; error: number; channels: number[] };
    cuts: {
      loud: number;
      fastPeak: number;
      errors: number[];
      liveErrors: number[];
      wakeError: number;
      grantError: number;
      endings: number[];
    };
    last: number;
    firstMs: number;
    before: number;
    peak: number;
    rate: number;
  };
  expect([22050, 48000]).toContain(edge.rate);
  expect(edge.firstMs).toBeLessThan(1);
  expect(edge.peak).toBeGreaterThan(0.02);
  expect(edge.before).toBeLessThan(0.0001);
  expect(edge.last).toBeLessThan(0.00001);
  expect(edge.overlap.channels).toEqual([1, 2]);
  expect(edge.overlap.peak).toBeGreaterThan(0.05);
  expect(edge.overlap.error).toBeLessThan(0.00001);
  expect(edge.cuts.loud).toBeGreaterThan(0.05);
  expect(edge.cuts.fastPeak).toBeGreaterThan(0.05);
  expect(edge.cuts.errors).toHaveLength(5);
  expect(Math.max(...edge.cuts.errors)).toBeLessThan(0.003);
  expect(edge.cuts.liveErrors).toHaveLength(5);
  expect(edge.cuts.wakeError).toBeLessThan(0.003);
  expect(edge.cuts.grantError).toBeLessThan(0.003);
  expect(Math.max(...edge.cuts.liveErrors)).toBeLessThan(0.003);
  expect(Math.max(...edge.cuts.endings)).toBeLessThan(0.0001);
});
