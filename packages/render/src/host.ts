/**
 * The render host: the page's one WebGL2 renderer, its canvas, its stage
 * and every GPU resource drawn on it, through context losses.
 */

import type { BudgetPlan, Signal, Tier, ViewportInfo } from '@kiln/core';
import { Container, TexturePool, type WebGLRenderer } from 'pixi.js';
import { Camera2D } from './camera.ts';
import {
  type Gpu,
  makeGpu,
  probeWebGL2,
  pumpTicker,
  quietTicker,
  retire,
} from './gpu.ts';
import type { RenderHost, RenderHostOptions } from './host-types.ts';
import { faceReady, LabelFont, type LabelFontSpec } from './labels.ts';
import { type LayerOptions, type Layers, LayerSet } from './layers.ts';
import * as meter from './meter.ts';
import { Passes } from './passes.ts';
import { PictureBank } from './pictures.ts';
import { checkPatches } from './pixi-patches.ts';
import {
  type GpuState,
  Lifeline,
  Listeners,
  type RenderEvent,
  unlinkedDuring,
} from './restore.ts';
import { type GpuScope, type ScopeLevel, ScopeTree } from './scope.ts';
import { Quality } from './tiers.ts';
import { Uploads } from './uploads.ts';

/** A size in CSS px and a pixel ratio. */
type View = Pick<ViewportInfo, 'width' | 'height' | 'dpr'>;

/** The host behind createRenderHost. */
class PixiHost<Id extends string, G extends string> implements RenderHost<
  Id,
  G
> {
  readonly stage = new Container({ label: 'stage' });
  readonly uploads: Uploads<Id, G>;
  readonly trackPicture: RenderHost['trackPicture'];
  readonly camera = new Camera2D();
  readonly passes: Passes;
  private readonly container: HTMLElement;
  private readonly o: RenderHostOptions<Id, G>;
  private readonly bank: PictureBank<Id, G>;
  private readonly scopes: ScopeTree<Id>;
  private readonly life: Lifeline;
  private readonly tiers: Quality;
  private readonly unfollow: () => void;
  private readonly events = new Listeners();
  private readonly unquiet: () => void;
  private gpu: Gpu;
  private view: View;
  private dirty = true;
  private layerSet: LayerSet<string> | null = null;
  private frameWaiters: (() => void)[] = [];

  constructor(
    container: HTMLElement,
    gpu: Gpu,
    view: View,
    unquiet: () => void,
    o: RenderHostOptions<Id, G>,
  ) {
    this.container = container;
    this.gpu = gpu;
    this.view = view;
    this.unquiet = unquiet;
    this.o = o;
    this.tiers = new Quality(o.tier);
    this.passes = new Passes(this.tiers.signal);
    this.unfollow = this.tiers.signal.subscribe(() => this.refit());
    const { catalog, pictures, cpuCopy, budget } = o;
    this.bank = new PictureBank(catalog, pictures, cpuCopy, budget);
    this.trackPicture = this.bank.trackPicture;
    this.life = new Lifeline({
      now: o.now,
      restore: (alive) => this.restoreAll(alive),
      recreate: (alive) => this.recreate(alive),
      emit: (event) => this.emit(event),
    });
    this.uploads = new Uploads(
      this.bank,
      {
        whenReady: () => this.whenDrawable(),
        drawable: () => this.drawable(),
        renderer: () => this.gpu.renderer,
        changed: () => this.invalidate(),
        measure: (overlap) => meter.measureGpu(budget, this.scopes, overlap),
      },
      o.budget,
      cpuCopy === 'encoded'
        ? () => (this.drawable() ? undefined : this.whenDrawable())
        : undefined,
    );
    this.scopes = new ScopeTree(
      {
        texture: (id) => this.bank.texture(id),
        drawable: () => this.drawable(),
        ended: (name) => budget.release(`render:${name}`),
      },
      () => TexturePool.clear(true),
    );
    this.attach(gpu.canvas);
  }

  get canvas(): HTMLCanvasElement {
    return this.gpu.canvas;
  }

  get renderer(): WebGLRenderer {
    return this.gpu.renderer;
  }

  get quality(): Signal<Tier> {
    return this.tiers.signal;
  }

  get state(): GpuState {
    return this.life.state;
  }

  get failure(): string | null {
    return this.life.failure;
  }

  scope(level: ScopeLevel): GpuScope<Id> {
    return this.scopes.scope(level);
  }

  live(level?: ScopeLevel): string[] {
    return this.scopes.live(level);
  }

  layers<N extends string>(
    names: readonly N[],
    o: LayerOptions<N> = {},
  ): Layers<N> {
    if (this.layerSet?.live === true)
      throw new Error(
        '[AGENT FIX]: this game already has its layers; call RenderHost.layers once per game scope (Again keeps them).',
      );
    const set = new LayerSet(this.stage, names, o);
    this.layerSet = set;
    this.scope('game').own(set);
    this.dirty = true;
    return set;
  }

  render(): void {
    pumpTicker(this.o.now() * 1000);
    this.draw();
    this.endFrame();
  }

  invalidate(): void {
    this.dirty = true;
  }

  /** @hot */
  govern(ms: number, calm: boolean, presentationHz?: number | null): Tier {
    return this.tiers.frame(ms, calm, presentationHz);
  }

  loaded(ms: number, reason?: 'load' | 'resume'): void {
    this.tiers.loaded(ms, reason);
  }

  async warm(): Promise<void> {
    await this.whenDrawable();
    this.bank.warm(this.gpu.renderer);
    await this.scopes.prepare(this.gpu.renderer);
  }

  async font(spec: LabelFontSpec, scope: GpuScope<Id>): Promise<LabelFont> {
    await faceReady(this.container.ownerDocument.fonts, spec, () =>
      this.nextFrame(),
    );
    if (this.life.state === 'disposed')
      throw new Error('the render host was disposed before the font installed');
    const resolution = meter.resolutionAt(0, this.view.dpr, this.o.maxDpr);
    return scope.own(new LabelFont(spec, resolution));
  }

  resize(view: View): void {
    this.view = {
      width: Math.max(1, Math.round(view.width)),
      height: Math.max(1, Math.round(view.height)),
      dpr: view.dpr,
    };
    this.refit();
  }

  fit(): BudgetPlan<string> {
    meter.measureGpu(this.o.budget, this.scopes);
    const plan = this.o.budget.plan();
    for (const group of plan.evict)
      if (this.isGroup(group) && this.uploads.resident(group))
        this.uploads.evict(group);
    if (plan.dropTier) this.tiers.drop();
    return plan;
  }

  async capture(): Promise<Uint8Array> {
    await this.life.whenReady();
    const { canvas, renderer } = this.gpu;
    renderer.render(this.stage);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((png) => {
        if (png === null)
          reject(new Error('the canvas gave no PNG to capture'));
        else resolve(png);
      }, 'image/png');
    });
    return new Uint8Array(await blob.arrayBuffer());
  }

  on(event: RenderEvent, fn: () => void): () => void {
    return this.events.on(event, fn);
  }

  dispose(): void {
    if (this.life.state === 'disposed') return;
    this.life.dispose();
    this.uploads.abandon(new Error('the render host was disposed'));
    try {
      this.scopes.page.dispose();
    } finally {
      for (const group of Object.keys(this.o.catalog.groups))
        if (this.isGroup(group) && this.uploads.resident(group))
          this.uploads.evict(group);
      this.bank.dispose();
      TexturePool.clear(true);
      this.detach(this.gpu.canvas);
      retire(this.gpu);
      this.unquiet();
      this.unfollow();
      this.passes.dispose();
      this.events.clear();
      this.o.budget.release('render:pool');
      this.endFrame();
    }
  }

  /**
   * Resolves once the renderer draws. A context can read lost before its
   * webglcontextlost is dispatched (Chromium dispatches a task later), so
   * this yields tasks until the loss reaches the lifeline, then waits for it
   * to settle.
   */
  private async whenDrawable(): Promise<void> {
    await this.life.whenReady();
    while (!this.drawable()) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      await this.life.whenReady();
    }
  }

  /** Uploads what play may this frame and draws the stage if it changed, once the renderer draws. */
  private draw(): void {
    if (!this.drawable()) return this.uploads.stageBackdrop(null);
    const { renderer } = this.gpu;
    const spare = this.uploads.frame(renderer);
    if (this.dirty) {
      if (this.o.debug === true) this.layerSet?.checkResident();
      this.dirty = false;
      renderer.render(this.stage);
    }
    this.uploads.finish(renderer, spare);
  }

  /** Resolves at the end of the next render() (or at dispose). */
  private nextFrame(): Promise<void> {
    return new Promise((resolve) => this.frameWaiters.push(resolve));
  }

  private endFrame(): void {
    const waiters = this.frameWaiters;
    this.frameWaiters = [];
    for (const resolve of waiters) resolve();
  }

  private drawable(): boolean {
    return this.life.state === 'ready' && !this.gpu.renderer.gl.isContextLost();
  }

  private isGroup(name: string): name is G {
    return Object.hasOwn(this.o.catalog.groups, name);
  }

  /** The drawing buffer the view and tier ask for. */
  private surface(): { width: number; height: number; resolution: number } {
    const { width, height, dpr } = this.view;
    const resolution = meter.resolutionAt(
      this.tiers.signal.get(),
      dpr,
      this.o.maxDpr,
    );
    return { width, height, resolution };
  }

  /** Resizes the renderer to surface(); the texture pool's sizes go with the old one. */
  private refit(): void {
    const { width, height, resolution } = this.surface();
    TexturePool.clear(true);
    this.gpu.renderer.resize(width, height, resolution);
    this.dirty = true;
  }

  private readonly onLost = () => this.life.lost();
  private readonly onRestored = () => this.life.restored();

  /** Listens after Pixi, which attached during init: Pixi restores its own systems first. */
  private attach(canvas: HTMLCanvasElement): void {
    const { budget, cpuCopy } = this.o;
    meter.watchDraws(this.renderer, budget, this.scopes, cpuCopy === 'encoded');
    canvas.addEventListener('webglcontextlost', this.onLost);
    canvas.addEventListener('webglcontextrestored', this.onRestored);
  }

  private detach(canvas: HTMLCanvasElement): void {
    canvas.removeEventListener('webglcontextlost', this.onLost);
    canvas.removeEventListener('webglcontextrestored', this.onRestored);
  }

  /**
   * Pictures, owners and targets on the current renderer, then the patches
   * and one watched draw: a program left unlinked throws, which recreates.
   */
  private async restoreAll(alive: () => boolean): Promise<void> {
    const { renderer } = this.gpu;
    await this.bank.restore(renderer, alive);
    if (alive()) await this.scopes.restore(renderer);
    if (!alive()) return;
    meter.measureGpu(this.o.budget, this.scopes);
    this.bank.resumeOpenings(renderer);
    checkPatches(renderer);
    // Only the watched draw's targets need to refill during a crossing.
    // Idle compile probes and offscreen bakes never return in play.
    if (this.o.cpuCopy === 'encoded') TexturePool.clear(true);
    const unlinked = unlinkedDuring(renderer.gl, () =>
      renderer.render(this.stage),
    );
    if (unlinked > 0)
      throw new Error(
        `${unlinked} shader programs did not link after the restore (pixijs/pixijs#12281)`,
      );
    this.dirty = true;
  }

  /** Retires the renderer and its canvas, then restores everything on fresh ones. */
  private async recreate(alive: () => boolean): Promise<void> {
    const old = this.gpu;
    this.detach(old.canvas);
    TexturePool.clear(true);
    retire(old);
    const next = await makeGpu(this.container.ownerDocument, this.surface());
    if (next === 'unsupported')
      throw new Error('the new canvas got no WebGL2 context');
    if (!alive()) {
      retire(next);
      return;
    }
    this.gpu = next;
    this.container.appendChild(next.canvas);
    this.attach(next.canvas);
    meter.rebuildGroups(this.stage);
    await this.restoreAll(alive);
  }

  /** Settles what `event` changes here, then tells the listeners. */
  private emit(event: RenderEvent): void {
    if (event === 'restored' || event === 'recreated')
      this.tiers.loaded(this.o.now() * 1000);
    if (event === 'failed')
      this.uploads.abandon(
        new Error(`the render host failed: ${this.failure}`),
      );
    this.events.emit(event);
  }
}

/**
 * The page's render host inside `container` (host-owned: input and resize
 * observers attach to it, never to the canvas), or 'unsupported' when the
 * page has no WebGL2. Each renderer gets a fresh canvas appended to the
 * container; Pixi's events, accessibility and system ticker never run.
 */
export async function createRenderHost<Id extends string, G extends string>(
  container: HTMLElement,
  o: RenderHostOptions<Id, G>,
): Promise<RenderHost<Id, G> | 'unsupported'> {
  const doc = container.ownerDocument;
  if (!probeWebGL2(doc)) return 'unsupported';
  const view: View = {
    width: Math.max(1, container.clientWidth),
    height: Math.max(1, container.clientHeight),
    dpr: doc.defaultView?.devicePixelRatio ?? 1,
  };
  const unquiet = quietTicker();
  const resolution = meter.resolutionAt(o.tier, view.dpr, o.maxDpr);
  const gpu = await makeGpu(doc, { ...view, resolution }).catch(
    (error: unknown) => {
      unquiet();
      throw error;
    },
  );
  if (gpu === 'unsupported') {
    unquiet();
    return 'unsupported';
  }
  container.appendChild(gpu.canvas);
  return new PixiHost(container, gpu, view, unquiet, o);
}
