/**
 * The page's host: createHost makes the devices for a game's container
 * and hands them to assembleHost, which node tests call with fakes.
 */

import { AssetLoader, type Catalog, webMedia } from '@kiln/assets';
import {
  AudioEngine,
  type Bus,
  type EngineContext,
  webAudioContext,
} from '@kiln/audio';
import {
  createBudget,
  DEVICE_BUDGETS,
  type DeviceClass,
  type InputLog,
  type KvPort,
  type MemoryBudget,
  signal,
  type Signal,
  type Tier,
} from '@kiln/core';
import type { Platform } from '@kiln/platform';
import type { RenderHost } from '@kiln/render';
import { BootLog, type BootPlan, planBoot } from './boot.ts';
import { exposeKiln, type KilnHandle } from './debug.ts';
import type { GameDef, GameTypes, HostRender } from './game.ts';
import { assertReplays } from './level.ts';
import { LiveRun } from './run.ts';
import type { Host, Run } from './status.ts';

/** Voices each bus holds at once, sounding or scheduled. */
export const HOST_VOICES: Readonly<Record<Bus, number>> = Object.freeze({
  music: 2,
  sfx: 16,
  ui: 4,
});

/** The quality tier a page starts at, by device class; a crash loop starts at 3. */
export const FIRST_TIER: Readonly<Record<DeviceClass, Tier>> = Object.freeze({
  desktop: 0,
  mobile: 1,
});

/** The page's boot record and what this boot made of it. */
export interface HostBoot {
  readonly log: BootLog;
  readonly plan: BootPlan;
}

/**
 * Reads the boot record from `kv` at wall time `nowMs` and plans the boot
 * (planBoot): the crash count is stored at once, the record marked clean
 * until a run starts a level, and the token to offer kept in the plan.
 */
export function openBoot(kv: KvPort, nowMs: number): HostBoot {
  const log = new BootLog(kv);
  const plan = planBoot(log.current, nowMs);
  log.write({ token: null, clean: true, crashes: plan.crashes });
  return { log, plan };
}

/** The devices a host runs games on: the page's, or fakes in node tests. */
export interface HostDevices<R extends HostRender> {
  readonly platform: Platform;
  readonly render: R;
  readonly audio: AudioEngine<EngineContext>;
  /** The loader of `catalog`, which the render host takes its pictures from. */
  readonly loader: AssetLoader;
  readonly catalog: Catalog;
  /** The page's budget, shared by the render host and the audio engine. */
  readonly budget: MemoryBudget;
  /** Wall clock ms (Date.now), for resume tokens. */
  readonly wallMs: () => number;
  /** Publishes each run's debug handle (null: none); absent outside DEV and e2e. */
  readonly expose?: (handle: KilnHandle | null) => void;
  /** DEV and e2e: runs check every STATE_CHECK_FRAMES frames that their frame phase leaves the sim state alone. */
  readonly debug?: boolean;
}

/**
 * The host over devices already made. It subscribes the audio device's
 * unlock to every gesture (inside the DOM handler, before any action) and
 * runs one game at a time, all on `d.catalog`.
 */
export function assembleHost<R extends HostRender>(
  d: HostDevices<R>,
  boot: HostBoot = openBoot(d.platform.kv, d.wallMs()),
): Host<R> {
  return bindHost(d, boot, d.platform.input.onGesture(d.audio.device.unlock));
}

function bindHost<R extends HostRender>(
  d: HostDevices<R>,
  boot: HostBoot,
  unlock: () => void,
): Host<R> {
  let current: { dispose(): void } | null = null;
  let stamp = 0;
  const nextStamp = () => {
    stamp += 1;
    return stamp;
  };
  return {
    render: d.render,
    audio: d.audio,
    platform: d.platform,
    resumed: boot.plan.offer,
    start<G extends GameTypes>(
      def: GameDef<G, R>,
      o: G['options'],
      replay?: InputLog<G['action'], G['options']>,
    ): Run<G> {
      if (def.catalog !== d.catalog)
        throw new RangeError(
          `[AGENT FIX]: ${def.id}'s catalog is not the one this host was made with; make the host with the game's catalog (createHost's catalog option).`,
        );
      if (replay !== undefined) assertReplays(def.sim, o, replay);
      current?.dispose();
      const run = new LiveRun(
        def,
        o,
        { ...d, nextStamp, boot: boot.log, debug: d.debug ?? false },
        replay ?? null,
      );
      current = run;
      d.expose?.(run.debug());
      return run;
    },
    dispose() {
      current?.dispose();
      current = null;
      unlock();
      d.expose?.(null);
      d.render.dispose();
      void d.audio.dispose();
      d.platform.dispose();
    },
  };
}

/** How createHost makes the page's host. */
export interface HostOptions {
  /** External speaker permission for the whole page, including the title before renderer activation. */
  readonly audioOutput?: Signal<boolean>;
  /** Install a player's static shader bindings before WebGL setup under a restrictive content policy. */
  readonly prepareRenderer?: () => Promise<unknown>;
  /** DEV and e2e: window.__kiln, and the render host's placeholder checks. */
  readonly debug: boolean;
  /** The game's catalog: the loader and the render host are made for it. */
  readonly catalog: Catalog;
}

function disposed() {
  return new Error('Page disposed during renderer setup');
}

type RendererFactory<R extends HostRender> = () => Promise<R | 'unsupported'>;
type Activation<R extends HostRender> = Host<R> | 'unsupported' | Error | null;

/** The title can read saves, unlock audio and accept a selection before anyone needs a canvas. */
export class PreparedHost<R extends HostRender = HostRender> {
  private readonly state = signal<Activation<R>>(null);
  private readonly devices: Omit<HostDevices<R>, 'render'>;
  private readonly boot: HostBoot;
  private readonly load: () => Promise<RendererFactory<R>>;
  private readonly unlock: () => void;
  private active: Promise<Host<R> | 'unsupported'> | undefined;
  private closed = false;
  readonly platform: Platform;
  readonly audio: AudioEngine<EngineContext>;
  /** Title and fight share downloads, reservations and the page's compressed audio budget. */
  readonly loader: AssetLoader;
  /** Empty across a missed download. Device setup failure requires a new page owner. */
  readonly current: Signal<Activation<R>> = this.state;

  constructor(
    devices: Omit<HostDevices<R>, 'render'>,
    boot: HostBoot,
    load: () => Promise<RendererFactory<R>>,
  ) {
    this.devices = devices;
    this.boot = boot;
    this.load = load;
    this.platform = devices.platform;
    this.audio = devices.audio;
    this.loader = devices.loader;
    this.unlock = this.platform.input.onGesture(this.audio.device.unlock);
  }

  /** Release early devices or the host they became, including a late renderer still in flight. */
  dispose() {
    if (this.closed) return;
    this.closed = true;
    const value = this.state.get();
    if (value && value !== 'unsupported' && !(value instanceof Error)) {
      value.dispose();
      return;
    }
    this.unlock();
    void this.audio.dispose();
    this.platform.dispose();
  }

  /** All requests share one attempt. Only the module download can be retried on this page. */
  activate(): Promise<Host<R> | 'unsupported'> {
    if (this.closed) return Promise.reject(disposed());
    this.active ??= this.load().then(
      (make) => this.attach(make),
      (error: unknown) => {
        this.active = undefined;
        throw error;
      },
    );
    return this.active;
  }

  private async attach(
    make: RendererFactory<R>,
  ): Promise<Host<R> | 'unsupported'> {
    if (this.closed) throw disposed();
    const render = await this.create(make);
    if (this.closed) {
      if (render !== 'unsupported') render.dispose();
      throw disposed();
    }
    if (render === 'unsupported') {
      this.dispose();
      this.state.set(render);
      return render;
    }
    const host = bindHost<R>(
      { ...this.devices, render },
      this.boot,
      this.unlock,
    );
    this.state.set(host);
    return host;
  }

  private async create(make: RendererFactory<R>) {
    try {
      return await make();
    } catch (cause) {
      const error = cause instanceof Error ? cause : new Error(String(cause));
      if (!this.closed) {
        this.dispose();
        this.state.set(error);
      }
      throw error;
    }
  }
}

/** Reserve the page and its gesture listener. Only activation imports the renderer and acquires WebGL. */
export function prepareHost(
  container: HTMLElement,
  p: Platform,
  o: HostOptions,
): PreparedHost<RenderHost> {
  const wallMs = () => Date.now();
  const boot = openBoot(p.kv, wallMs());
  const budget = createBudget(DEVICE_BUDGETS[p.deviceClass]);
  const beforeBitmap = () => {
    const active = page.current.get();
    if (active && active !== 'unsupported' && !(active instanceof Error))
      return active.render.uploads.beforeBitmap?.();
    return undefined;
  };
  const loader = new AssetLoader(
    o.catalog,
    webMedia(beforeBitmap, p.suspendMedia),
    budget,
  );
  const audio = new AudioEngine({
    createContext: webAudioContext,
    budget,
    voices: HOST_VOICES,
    audioOutput: o.audioOutput,
  });
  const page: PreparedHost<RenderHost> = new PreparedHost<RenderHost>(
    {
      platform: p,
      audio,
      loader,
      catalog: o.catalog,
      budget,
      wallMs,
      expose: o.debug ? exposeKiln : undefined,
      debug: o.debug,
    },
    boot,
    async () => {
      const [{ createRenderHost }] = await Promise.all([
        import('@kiln/render'),
        o.prepareRenderer?.(),
      ]);
      return () =>
        createRenderHost(container, {
          maxDpr: 2,
          budget,
          tier: boot.plan.tier3 ? 3 : FIRST_TIER[p.deviceClass],
          thermal: p.thermal,
          powerSaving: p.powerSaving,
          now: () => p.frames.now() / 1000,
          lifecycle: p.lifecycle,
          cpuCopy: p.deviceClass === 'mobile' ? 'encoded' : 'bitmap',
          catalog: o.catalog,
          pictures: loader,
          debug: o.debug,
        });
    },
  );
  return page;
}

/** Start the page immediately for a game that draws from its first screen. */
export async function createHost(
  container: HTMLElement,
  p: Platform,
  o: HostOptions,
): Promise<Host<RenderHost> | 'unsupported'> {
  const page = prepareHost(container, p, o);
  try {
    return await page.activate();
  } catch (error) {
    page.dispose();
    throw error;
  }
}
