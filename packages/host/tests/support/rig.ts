/**
 * The host on fakes: FakePlatform, FakeRenderHost, the real AudioEngine on
 * a FakeAudioContext and the real AssetLoader on FakeMedia, playing the
 * testkit's metronome. The only module here that builds devices.
 */

import { AssetLoader } from '@kiln/assets';
import { AudioEngine } from '@kiln/audio';
import { createBudget, DEVICE_BUDGETS } from '@kiln/core';
import {
  FakeAudioContext,
  FakeMedia,
  FakePlatform,
  type FakePlatformOptions,
  FakeRenderHost,
  fakePicture,
  metronome,
  type MetronomeCommand,
  type MetronomeEvent,
  type MetronomeLane,
  type MetronomeOptions,
  MetronomeProbe,
  type MetronomeSave,
  type MetronomeScreen,
  type MetronomeState,
  type MetronomeUi,
  type ProbeCall,
} from '../../../testkit/src/index.ts';
import { BootLog } from '../../src/boot.ts';
import {
  assembleHost,
  type BootRecord,
  type GameDef,
  type Host,
  type KilnHandle,
  type ResumeToken,
  type Run,
  type RunStatus,
} from '../../src/index.ts';

export { MetronomeProbe, type ProbeCall };

/** The metronome's types, as a GameDef takes them. */
export interface MetronomeTypes {
  state: MetronomeState;
  action: MetronomeLane;
  event: MetronomeEvent;
  options: MetronomeOptions;
  save: MetronomeSave;
  ui: MetronomeUi;
  command: MetronomeCommand;
  screen: MetronomeScreen;
}

/** The metronome as a GameDef: its scene is `probes`, its 'end' event the final level's end; `over` replaces members. */
export function game(
  probes: readonly MetronomeProbe[] = [],
  over: Partial<GameDef<MetronomeTypes, FakeRenderHost>> = {},
): GameDef<MetronomeTypes, FakeRenderHost> {
  return {
    ...metronome,
    scene: () => probes,
    outcome: (ev) => (ev.type === 'end' ? 'final' : null),
    ...over,
  };
}

/** A host on fakes and the fakes under it. */
export interface Rig {
  readonly platform: FakePlatform;
  readonly render: FakeRenderHost;
  readonly context: FakeAudioContext;
  readonly media: FakeMedia;
  /** The wall clock (Date.now) the host reads, in ms. */
  readonly wall: { ms: number };
  /** The debug handle the host published for its run, as window.__kiln holds it. */
  readonly kiln: { current: KilnHandle | null };
  readonly host: Host<FakeRenderHost>;
}

type RigOptions = FakePlatformOptions & {
  readonly wallMs?: number;
  readonly debug?: boolean;
  readonly refusal?: 'wait' | 'reject';
};

/** Real host devices on a fake page, before any unlock listener or renderer has been adopted. */
export function rigDevices(o: RigOptions = {}) {
  const platform = new FakePlatform({ startMs: 1000, ...o });
  const context = new FakeAudioContext({
    page: platform.frames,
    refusal: o.refusal ?? 'wait',
  });
  const budget = createBudget(DEVICE_BUDGETS.desktop);
  const audio = new AudioEngine({
    createContext: () => context,
    budget,
    voices: { music: 2, sfx: 16, ui: 4 },
  });
  const media = new FakeMedia()
    .route('/arcade/faces.webp', fakePicture(576, 384, 70_510))
    .route('/audio/coin.mp3', new Uint8Array(5477).fill(1));
  const loader = new AssetLoader<string, string>(metronome.catalog, media);
  const render = new FakeRenderHost({ budget });
  const wall = { ms: o.wallMs ?? 1_700_000_000_000 };
  const kiln: Rig['kiln'] = { current: null };
  const devices = {
    platform,
    render,
    audio,
    loader,
    catalog: metronome.catalog,
    budget,
    wallMs: () => wall.ms,
    expose: (handle: KilnHandle | null) => {
      kiln.current = handle;
    },
    debug: o.debug ?? false,
  };
  return { platform, render, context, media, wall, kiln, devices };
}

/** A host on a fresh fake page at 1000 ms with the metronome's two files. */
export function rig(o: RigOptions = {}): Rig {
  const { devices, ...rest } = rigDevices(o);
  return { ...rest, host: assembleHost(devices) };
}

/** The boot record `r` holds, read anew from its storage. */
export function bootRecord(r: Rig): BootRecord {
  return new BootLog(r.platform.kv).current;
}

/** The boot record of a level of the metronome at seed 7, level 1, written at `r`'s wall time and `clean` or not. */
export function levelRecord(r: Rig, clean: boolean): BootRecord {
  const payload = { seed: 7, level: 1 };
  const token: ResumeToken = {
    game: metronome.id,
    rules: metronome.sim.rules,
    payload,
    atMs: r.wall.ms,
  };
  return { token, clean, crashes: 0 };
}

/** Resolves with the run's status once it has left booting and loading. */
export function settled(run: Run<MetronomeTypes>): Promise<RunStatus> {
  return new Promise((resolve) => {
    const done = (status: RunStatus) =>
      status.kind !== 'booting' && status.kind !== 'loading';
    if (done(run.status.get())) return resolve(run.status.get());
    const end = run.status.subscribe((status) => {
      if (!done(status)) return;
      end();
      resolve(status);
    });
  });
}

/** A press of `lane` stamped at page time `ms`. */
export type Tap = readonly [ms: number, lane: MetronomeLane];

/**
 * Display frames every 1000 / `hz` ms after the page clock's reading until
 * `untilMs`, each tap pressed before the first frame at or after its time.
 * Frame k is stamped start + k * 1000 / hz, so the stamps carry no
 * rounding drift.
 */
export function play(
  platform: FakePlatform,
  hz: number,
  untilMs: number,
  taps: readonly Tap[] = [],
): void {
  const start = platform.frames.ms;
  let next = 0;
  for (let k = 1; start + (k * 1000) / hz <= untilMs; k += 1) {
    const at = start + (k * 1000) / hz;
    for (
      let tap = taps[next];
      tap !== undefined && tap[0] <= at;
      tap = taps[next]
    ) {
      platform.press(tap[1], tap[0]);
      next += 1;
    }
    platform.frame(at);
  }
}
