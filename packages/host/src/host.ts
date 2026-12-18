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
  type Tier,
} from '@kiln/core';
import type { Platform } from '@kiln/platform';
import { createRenderHost, type RenderHost } from '@kiln/render';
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
  const unlock = d.platform.input.onGesture(d.audio.device.unlock);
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
  /** DEV and e2e: window.__kiln, and the render host's placeholder checks. */
  readonly debug: boolean;
  /** The game's catalog: the loader and the render host are made for it. */
  readonly catalog: Catalog;
}

/**
 * The page's one host in `container` over `p` (webPlatform(container)):
 * budget by device class, loader, render host (tier 3 after a crash loop,
 * else FIRST_TIER) and audio engine. 'unsupported' without WebGL2.
 */
export async function createHost(
  container: HTMLElement,
  p: Platform,
  o: HostOptions,
): Promise<Host<RenderHost> | 'unsupported'> {
  const wallMs = () => Date.now();
  const boot = openBoot(p.kv, wallMs());
  const budget = createBudget(DEVICE_BUDGETS[p.deviceClass]);
  const loader = new AssetLoader(o.catalog, webMedia());
  const render = await createRenderHost(container, {
    maxDpr: 2,
    budget,
    tier: boot.plan.tier3 ? 3 : FIRST_TIER[p.deviceClass],
    now: () => p.frames.now() / 1000,
    cpuCopy: p.deviceClass === 'mobile' ? 'encoded' : 'bitmap',
    catalog: o.catalog,
    pictures: loader,
    debug: o.debug,
  });
  if (render === 'unsupported') return 'unsupported';
  const audio = new AudioEngine({
    createContext: webAudioContext,
    budget,
    voices: HOST_VOICES,
  });
  const expose = o.debug ? exposeKiln : undefined;
  return assembleHost(
    {
      platform: p,
      render,
      audio,
      loader,
      catalog: o.catalog,
      budget,
      wallMs,
      expose,
      debug: o.debug,
    },
    boot,
  );
}
