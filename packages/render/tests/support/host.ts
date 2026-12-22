/**
 * A render host on the fake page of support/gl.ts, with the test catalog's
 * pictures, a desktop budget and a clock the test sets.
 */

import assert from 'node:assert/strict';
import { AssetLoader, type MediaPath } from '../../../assets/src/index.ts';
import { FakeMedia, fakePicture } from '../../../testkit/src/index.ts';
import {
  type BudgetCaps,
  createBudget,
  DEVICE_BUDGETS,
  type LifecyclePort,
  type MemoryBudget,
  type ThermalState,
  type Signal,
  type Tier,
} from '../../../core/src/index.ts';
import type { TestContext } from 'node:test';
import {
  bitmapTexture,
  type CpuCopy,
  createRenderHost,
  type RenderHost,
} from '../../src/index.ts';
import {
  catalog,
  type FakeGL,
  FakePictures,
  fakePage,
  glOf,
  type Page,
  type TestGroup,
  type TestId,
} from './gl.ts';

/** A host under test and what it runs on. */
export interface Rig {
  readonly host: RenderHost<TestId, TestGroup>;
  /** Every event the host reported, in order. */
  readonly events: string[];
  readonly page: Page;
  readonly pictures: FakePictures;
  readonly budget: MemoryBudget;
  /** The context of the host's canvas now. */
  readonly gl: () => FakeGL;
  /** Sets the host's clock, seconds. */
  readonly at: (seconds: number) => void;
}

/** What a rig may change from its defaults. */
export interface RigOptions {
  readonly page?: Page;
  readonly cpuCopy?: CpuCopy;
  readonly lifecycle?: LifecyclePort;
  readonly thermal?: Signal<ThermalState>;
  readonly powerSaving?: Signal<boolean>;
  readonly tier?: Tier;
  readonly caps?: BudgetCaps;
  readonly debug?: boolean;
}

/** A host on a fresh fake page (800×450 at DPR 3), or throws when it is 'unsupported'. */
export async function openHost(o: RigOptions = {}): Promise<Rig> {
  const page = o.page ?? fakePage();
  const pictures = new FakePictures();
  const budget = createBudget(o.caps ?? DEVICE_BUDGETS.desktop);
  let clock = 0;
  const host = await createRenderHost<TestId, TestGroup>(page.element, {
    maxDpr: 2,
    budget,
    tier: o.tier ?? 0,
    thermal: o.thermal,
    powerSaving: o.powerSaving,
    lifecycle: o.lifecycle,
    now: () => clock,
    cpuCopy: o.cpuCopy ?? 'bitmap',
    catalog,
    pictures,
    debug: o.debug,
  });
  if (host === 'unsupported') throw new Error('the fake page has WebGL2');
  return {
    host,
    events: recordEvents(host),
    page,
    pictures,
    budget,
    gl: () => glOf(host.canvas),
    at: (seconds) => {
      clock = seconds;
    },
  };
}

/**
 * Feeds `seconds` of display frames to host.govern from `fromMs`, calm:
 * 60 Hz, and with `late` every tenth frame 40 ms late, so each 2 s window
 * reads slow. Returns the ms after the last frame.
 */
export function frames(
  host: RenderHost<TestId, TestGroup>,
  fromMs: number,
  seconds: number,
  late: boolean,
): number {
  let ms = fromMs;
  for (let frame = 1; ms < fromMs + seconds * 1000; frame += 1) {
    ms += late && frame % 10 === 0 ? 40 : 1000 / 60;
    host.govern(ms, true);
  }
  return ms;
}

/** Lets every pending promise and immediate run (mocked timers stay put). */
export async function flush(): Promise<void> {
  for (let turn = 0; turn < 20; turn += 1)
    await new Promise<void>((resolve) => setImmediate(resolve));
}

/** Counts the stage draws of the host's renderer now, through Pixi's postrender runner. */
export function countDraws(rig: Rig): () => number {
  let draws = 0;
  rig.host.renderer.runners.postrender.add({
    postrender: () => {
      draws += 1;
    },
  });
  return () => draws;
}

/** The events a host reports, in order. */
export function recordEvents(host: RenderHost<TestId, TestGroup>): string[] {
  const events: string[] = [];
  for (const event of ['lost', 'restored', 'recreated', 'failed'] as const)
    host.on(event, () => events.push(event));
  return events;
}

/** Mocks setTimeout for the rest of `t`: the host's restore macrotask and deadline run on advance(). */
export function mockTimers(t: TestContext): void {
  t.mock.timers.enable({ apis: ['setTimeout'] });
}

/** Moves mocked time on by `ms` and lets what follows run. */
export async function advance(t: TestContext, ms = 1): Promise<void> {
  t.mock.timers.tick(ms);
  await flush();
}

/** Loses the rig's context, has the browser restore it, and runs the restore (mocked timers). */
export async function outage(t: TestContext, rig: Rig): Promise<void> {
  const gl = rig.gl();
  gl.lose();
  gl.restore();
  await advance(t);
}

/** A picture loaded outside the catalog, through the real loader. */
export async function filePicture(
  { host }: Rig,
  url: MediaPath,
  width = 1024,
  height = 512,
  track = host.trackPicture.bind(host),
) {
  const media = new FakeMedia().route(url, fakePicture(width, height));
  const files = new AssetLoader(catalog, media);
  const owner = {};
  await files.loadFile(url, 'image', {
    owner,
    signal: new AbortController().signal,
  });
  const bitmap = files.bitmap(url);
  assert.ok(bitmap !== null && bitmap.width === width);
  const texture = bitmapTexture(bitmap, url);
  track(texture, url, files);
  return {
    texture,
    bitmap,
    files,
    media,
    release() {
      texture.destroy(true);
      files.release(owner);
    },
  };
}

/** Encoded restore copies under the full mobile budget, scoped to the test. */
export async function openPhoneHost(t: TestContext): Promise<Rig> {
  const rig = await openHost({
    cpuCopy: 'encoded',
    caps: DEVICE_BUDGETS.mobile,
  });
  t.after(() => rig.host.dispose());
  return rig;
}
