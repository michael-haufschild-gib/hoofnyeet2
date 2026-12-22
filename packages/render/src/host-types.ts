/**
 * What a render host is made with and what it offers: the contract of
 * createRenderHost.
 */

import type { AssetLoader, Catalog, MediaPath } from '@kiln/assets';
import type {
  BudgetPlan,
  LifecyclePort,
  MemoryBudget,
  Signal,
  ThermalState,
  Tier,
} from '@kiln/core';
import type { Container, Texture, WebGLRenderer } from 'pixi.js';
import type { RenderView } from './gpu.ts';
import type { Camera2D } from './camera.ts';
import type { LabelFont, LabelFontSpec } from './labels.ts';
import type { LayerOptions, Layers } from './layers.ts';
import type { PassRegistry } from './passes.ts';
import type { CpuCopy, PictureSource } from './pictures.ts';
import type { GpuState, RenderEvent } from './restore.ts';
import type { GpuScope, ScopeLevel } from './scope.ts';
import type { UploadQueue } from './uploads.ts';

/** What a render host is made with. */
export interface RenderHostOptions<Id extends string, G extends string> {
  /** The most device pixels per CSS px drawn (2). */
  readonly maxDpr: number;
  /** The page's budget; the host meters 'gpu' and 'imageCopies' on it. */
  readonly budget: MemoryBudget;
  /** The quality tier to start at (3 after a crash loop). */
  readonly tier: Tier;
  /** A cached system advisory on installed devices, shared across sessions. */
  readonly thermal?: Signal<ThermalState> | undefined;
  /** Battery Saver or Low Power Mode, when the installed player reports it. */
  readonly powerSaving?: Signal<boolean> | undefined;
  /**
   * The host's clock, seconds: frame stamps for Pixi's scheduler, failure
   * times, and (times 1000) the ms govern() and loaded() are given.
   */
  readonly now: () => number;
  /** Pause recovery deadlines while the platform is hidden. Omit for an always visible renderer. */
  readonly lifecycle?: LifecyclePort;
  /** 'bitmap' on desktop, 'encoded' on phones. */
  readonly cpuCopy: CpuCopy;
  /** The game's catalog: picture sizes and load groups. */
  readonly catalog: Catalog<Id, G>;
  /** The loader that holds the pictures' bitmaps and encoded bytes. */
  readonly pictures: PictureSource<Id, G>;
  /** DEV and e2e builds: render() throws when a gameplay layer draws a picture that is not resident. */
  readonly debug?: boolean;
}

/**
 * The page's renderer and what it draws. Never hold `canvas` or
 * `renderer` across 'recreated': both are new then.
 */
export interface RenderHost<
  Id extends string = string,
  G extends string = string,
> {
  /** The canvas drawn on now, inside the host's container. */
  readonly canvas: HTMLCanvasElement;
  readonly renderer: WebGLRenderer;
  /** The root of everything drawn; it survives a recreate. */
  readonly stage: Container;
  readonly uploads: UploadQueue<G>;
  /**
   * Meter a loose bitmapTexture and apply the host's copy policy.
   * Register once, before drawing, and keep its loader owner until
   * texture.destroy(true). All frames share this source. On desktop Pixi's
   * collector and the open bitmap still own the upload cycle.
   */
  trackPicture(
    texture: Texture,
    url: MediaPath,
    files: Pick<AssetLoader, 'bitmap' | 'encoded' | 'redecode'>,
  ): void;
  /** The world camera presenters shake, kick, tick and apply. */
  readonly camera: Camera2D;
  /** Every pass in use, kept at the mode the quality tier gives it. */
  readonly passes: PassRegistry;
  /** The quality tier drawn at: govern() moves it, fit() puts a floor under it. */
  readonly quality: Signal<Tier>;
  /** Where the renderer is in a loss: it draws only while 'ready'. */
  readonly state: GpuState;
  /** Why the latest restore or recreate failed, for logs; null until one has. */
  readonly failure: string | null;
  /** The live scope at `level` (page, then game, run, level inside it), started when there is none. */
  scope(level: ScopeLevel): GpuScope<Id>;
  /** Again retires all level owners and may reuse the renderer's idle filter surfaces. */
  retryLevel(): void;
  /** What the live scope at `level` (default the page) still owns, as `path:label`, for leak tests. */
  live(level?: ScopeLevel): string[];
  /**
   * The game's layers under the stage, in draw order (see LayerSet), owned
   * by the game scope: one set per game, gone when the game scope ends.
   */
  layers<N extends string>(names: readonly N[], o?: LayerOptions<N>): Layers<N>;
  /**
   * The frame's render step: pumps Pixi's scheduler, uploads what play may
   * this frame, and draws the stage when anything invalidated it. Draws
   * nothing until a loss has settled. Use `redraw` to present a new pose
   * immediately without requesting another display callback.
   */
  render(redraw?: boolean): void;
  /** The stage changed: the next render() draws it. */
  invalidate(): void;
  /**
   * Before drawing, judge the presentation stamp (`ms`) and GameDef.calm
   * against the intended rate, or estimate it when unknown. Returns this
   * frame's tier. A change resizes the drawing buffer, clears the texture
   * pool and moves every pass to its mode.
   */
  govern(ms: number, calm: boolean, presentationHz?: number | null): Tier;
  /** Reset observation. Loads and restores hold the tier for 3 s. A resume adds no hold. */
  loaded(ms: number, reason?: 'load' | 'resume'): void;
  /**
   * Compiles every owned pass's programs (GpuOwner.prepare), under the
   * loader, so play never waits on a compile. On a restart, also settles
   * pending phone picture uploads before fit() sets the quality floor.
   * Rejects when a program fails to link.
   */
  warm(): Promise<void>;
  /**
   * Installs a label font owned by `scope`, once its face is loaded in the
   * page (a catalog font entry) and one more frame has passed (WebKit draws
   * a fresh face only a frame later). Rejects with an [AGENT FIX] Error when
   * the face is not loaded within FONT_WAIT_FRAMES frames.
   */
  font(spec: LabelFontSpec, scope: GpuScope<Id>): Promise<LabelFont>;
  /** Redraw at `view`. Changes in size or density clear the texture pool. */
  resize(view: RenderView): void;
  /**
   * Meters every scope and the texture pool on the budget, then frees the
   * render side of its plan: evicted groups' textures, and one tier down
   * for good on dropTier. Returns the plan, for the caller to free each
   * evicted group's other holdings (loader copies, decoded audio) and
   * release it.
   */
  fit(): BudgetPlan<string>;
  /** The stage drawn now, as PNG bytes, once the renderer draws. */
  capture(): Promise<Uint8Array>;
  /** 'work' asks a sleeping frame loop to service an invalidation, upload or font. */
  on(event: RenderEvent | 'work', fn: () => void): () => void;
  /** Frees every scope, texture and the renderer, and removes the canvas. */
  dispose(): void;
}
