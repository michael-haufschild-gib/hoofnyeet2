/**
 * The upload queue: pictures move from the loader's bitmaps to the GPU at
 * most UPLOAD_POLICY.frameBytes a frame in play, all at once under a loader.
 */

import type { MemoryBudget } from '@kiln/core';
import type { Texture, WebGLRenderer } from 'pixi.js';
import {
  PROP_BYTES,
  stageBitmap,
  pooledBytes,
  releaseIdleScreen,
  UPLOAD_POLICY,
} from './meter.ts';
import type { PictureBank } from './pictures.ts';

/** How a group's pictures reach the GPU. */
export interface UploadQueue<G extends string> {
  /** Hold fresh phone bitmaps during a context loss. Existing uploads restore first. */
  readonly beforeBitmap?: () => Promise<void> | undefined;
  /**
   * Register a loose picture under a loader. Phones upload and close it as
   * it arrives. A desktop can prebind the texture while keeping the original
   * bitmap for collection and recovery. During a crossfade allow for two stages.
   * Standby waits for warm() to give the cast priority. A prop arriving
   * after the cast can use the same spare room immediately.
   */
  readonly stageOpening: (
    ...args: [
      ...Parameters<PictureBank<string, string>['trackPicture']>,
      mode?: 'crossfade' | 'standby' | 'prop',
    ]
  ) => void;
  /**
   * Makes every picture of `group` resident: decoded from the loader (which
   * must hold the group), uploaded, and swapped into its stable texture.
   * Under a loader (`loader: true`) all upload at once, each as soon as the
   * renderer draws; in play at most UPLOAD_POLICY.frameBytes a frame, from
   * RenderHost.render, and a group holding a bigger picture rejects with an
   * [AGENT FIX] Error. Meters the group's 'gpu' and 'imageCopies' lines.
   * Rejects if the host fails or is disposed first.
   */
  group(group: G, o: { readonly loader: boolean }): Promise<void>;
  /**
   * Offer one tracked phone picture for this transition frame, outside
   * combat. Only the last offer counts. Pass null to withdraw. Busy or tight
   * frames leave it for the first draw, and no offers carry over. Small
   * props use half a frame. Only the handoff retires screen-sized passes.
   */
  stageBackdrop(texture: Texture | null, kind?: 'handoff' | 'prop'): void;
  /**
   * Shows the placeholder again for every picture of `group` that no other
   * resident group holds, frees their GPU textures, and meters 0 on the
   * group's 'gpu' and 'imageCopies' lines; the loader's copies are its
   * owner's to release.
   */
  evict(group: G): void;
  /** True once group() finished for `group`, until evict(). */
  resident(group: G): boolean;
  /** Bytes waiting for frames to upload them. */
  readonly pendingBytes: number;
}

/** What the queue needs from its host. */
export interface UploadHost {
  /** Resolves once the renderer draws; rejects once it failed or was disposed. */
  whenReady(): Promise<void>;
  drawable(): boolean;
  renderer(): WebGLRenderer;
  /** A texture changed: the stage needs drawing. */
  changed(): void;
  /** Refresh live targets and return the bytes retired from the pool before admission. */
  measure(overlap?: WebGLRenderer): number;
}

/** A decoded picture waiting for a frame. */
interface Job<Id extends string> {
  readonly id: Id;
  readonly bitmap: ImageBitmap;
  readonly bytes: number;
  readonly resolve: () => void;
  readonly reject: (error: Error) => void;
}

/** A picture and its decoded bitmap. */
interface Decoded<Id extends string> {
  readonly id: Id;
  readonly bitmap: ImageBitmap;
}

/** The queue behind RenderHost.uploads. */
export class Uploads<
  Id extends string,
  G extends string,
> implements UploadQueue<G> {
  readonly beforeBitmap: UploadQueue<G>['beforeBitmap'];
  private readonly bank: PictureBank<Id, G>;
  private readonly host: UploadHost;
  private readonly budget: MemoryBudget;
  private queue: Job<Id>[] = [];
  private backdrop: Texture | null = null;
  private backdropBytes = UPLOAD_POLICY.backdropBytes;
  private refill = 0;
  private readonly groups = new Set<G>();
  private readonly loading = new Map<G, Promise<void>>();

  constructor(
    bank: PictureBank<Id, G>,
    host: UploadHost,
    budget: MemoryBudget,
    beforeBitmap?: UploadQueue<G>['beforeBitmap'],
  ) {
    this.beforeBitmap = beforeBitmap;
    this.bank = bank;
    this.host = host;
    this.budget = budget;
  }

  readonly stageOpening: UploadQueue<G>['stageOpening'] = (
    texture,
    url,
    files,
    mode,
  ) => {
    const resident = this.bank.trackPicture(texture, url, files);
    const renderer =
      mode !== 'standby' && this.host.drawable() ? this.host.renderer() : null;
    if (!this.beforeBitmap)
      return this.stageDesktop(renderer, texture, Boolean(resident));
    if (renderer) this.measureOpening(renderer, mode === 'crossfade');
    const admission = mode === 'prop' ? 'standby' : (mode ?? 'opening');
    const retired = this.refill ? Math.max(0, this.refill - pooledBytes()) : 0;
    this.bank.prime(texture, renderer, admission, retired);
  };

  private stageDesktop(
    renderer: WebGLRenderer | null,
    texture: Texture,
    resident: boolean,
  ) {
    if (!renderer) return;
    // Another booking renews a live page for one normal collection interval without rebinding it.
    if (resident) return renderer.gc.addResource(texture.source, 'resource');
    this.host.measure();
    stageBitmap(this.budget, renderer, texture.source);
  }

  private measureOpening(renderer: WebGLRenderer, crossfade: boolean) {
    const released = this.host.measure(crossfade ? renderer : undefined);
    // A covered stage still pumps idle frames between downloads.
    if (released) this.refill = released + pooledBytes();
  }

  get pendingBytes(): number {
    let total = 0;
    for (const job of this.queue) total += job.bytes;
    return total;
  }

  group(group: G, o: { readonly loader: boolean }): Promise<void> {
    if (this.groups.has(group)) return Promise.resolve();
    const running = this.loading.get(group);
    if (running !== undefined) return running;
    const load = this.load(group, o.loader).finally(() =>
      this.loading.delete(group),
    );
    this.loading.set(group, load);
    return load;
  }

  evict(group: G): void {
    this.groups.delete(group);
    const kept = new Set([...this.groups].flatMap((g) => this.bank.ids(g)));
    for (const id of this.bank.ids(group))
      if (!kept.has(id)) this.bank.unload(id);
    this.budget.hold(group, 'gpu', 0);
    this.budget.hold(group, 'imageCopies', 0);
    this.host.changed();
  }

  resident(group: G): boolean {
    return this.groups.has(group);
  }

  stageBackdrop(texture: Texture | null, kind?: 'handoff' | 'prop') {
    if (kind === 'handoff' && this.beforeBitmap && this.host.drawable())
      releaseIdleScreen(this.host.renderer());
    this.backdropBytes = kind ? PROP_BYTES : UPLOAD_POLICY.backdropBytes;
    this.backdrop = texture;
  }

  /** Leave the whole frame to first binds and queued pictures when they need it. */
  finish(renderer: WebGLRenderer, spare: number) {
    const backdrop = this.backdrop;
    this.backdrop = null;
    const offer = backdrop && spare === UPLOAD_POLICY.frameBytes;
    if (offer || (this.refill && pooledBytes() >= this.refill)) {
      this.host.measure();
      this.refill = 0;
    }
    if (offer) this.bank.stageBackdrop(renderer, backdrop, this.backdropBytes);
    this.bank.trim(renderer, this.spareFrame(spare));
  }

  // A covered scene may release its cast without ever redrawing the old
  // backdrop. Let idle transfers resume once both stages fit either way.
  private spareFrame(spare: number) {
    if (!this.refill) return spare;
    const free = this.budget.caps.gpu - this.budget.used('gpu');
    return free >= this.refill + 2 * UPLOAD_POLICY.backdropBytes ? spare : 0;
  }

  /** Uploads waiting pictures, oldest first, and returns the frame's unspent bytes. */
  frame(renderer: WebGLRenderer): number {
    let spent = 0;
    for (;;) {
      const job = this.queue[0];
      if (job === undefined || spent + job.bytes > UPLOAD_POLICY.frameBytes)
        break;
      this.queue.shift();
      spent += job.bytes;
      this.bank.upload(job.id, job.bitmap, renderer);
      job.resolve();
    }
    if (spent > 0) this.host.changed();
    return UPLOAD_POLICY.frameBytes - spent;
  }

  /** Rejects every waiting picture with `error`: the host failed or ended. */
  abandon(error: Error): void {
    this.backdrop = null;
    const jobs = this.queue;
    this.queue = [];
    for (const job of jobs) job.reject(error);
  }

  private async load(group: G, loader: boolean): Promise<void> {
    const ids = this.bank.ids(group);
    const missing = ids.filter((id) => !this.bank.resident(id));
    if (!loader) this.refuseBig(group, missing);
    const decoded = await Promise.all(
      missing.map(async (id) => ({ id, bitmap: await this.bank.decode(id) })),
    );
    if (loader) await this.uploadNow(decoded);
    else await Promise.all(decoded.map((picture) => this.enqueue(picture)));
    this.groups.add(group);
    const { gpu, imageCopies } = this.bank.bytes(ids);
    this.budget.hold(group, 'gpu', gpu);
    this.budget.hold(group, 'imageCopies', imageCopies);
  }

  /** Under a loader: each picture as soon as the renderer draws. */
  private async uploadNow(decoded: readonly Decoded<Id>[]): Promise<void> {
    for (const { id, bitmap } of decoded) {
      await this.host.whenReady();
      this.bank.upload(id, bitmap, this.host.renderer());
    }
    this.host.changed();
  }

  private enqueue({ id, bitmap }: Decoded<Id>): Promise<void> {
    return new Promise((resolve, reject) => {
      this.queue.push({
        id,
        bitmap,
        bytes: this.bank.gpuBytes(id),
        resolve,
        reject,
      });
      if (this.queue.length === 1) this.host.changed();
    });
  }

  private refuseBig(group: G, ids: readonly Id[]): void {
    const big = ids.find(
      (id) => this.bank.gpuBytes(id) > UPLOAD_POLICY.frameBytes,
    );
    if (big === undefined) return;
    throw new Error(
      `[AGENT FIX]: picture ${big} of group ${group} is ${this.bank.gpuBytes(big)} bytes on the GPU, over the ${UPLOAD_POLICY.frameBytes} a frame of play may upload. Load ${group} under a loader: uploads.group(${group}, { loader: true }).`,
    );
  }
}
