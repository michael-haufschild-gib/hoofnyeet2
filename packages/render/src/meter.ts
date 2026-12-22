/**
 * What the render host meters and how tiers draw: the texture pool's bytes,
 * the resolution of each tier, and forcing a rebuild of the stage's
 * instructions for a new renderer.
 */

import type { MemoryBudget, Tier } from '@kiln/core';
import {
  type Container,
  type Text,
  isPow2,
  RenderGroup,
  Texture,
  TexturePool,
  type TextureSource,
  type WebGLRenderer,
} from 'pixi.js';
import {
  largeSurface,
  observeCaptions,
  poolBuckets,
  shareFilterTargets,
} from './pixi-patches.ts';
import type { ScopeTree } from './scope.ts';

const MB = 1024 * 1024;

/** RGBA bytes on WebGL2, including the levels generated after the base image upload. */
export function pictureGpuBytes(source: TextureSource) {
  let w = source.pixelWidth;
  let h = source.pixelHeight;
  let pixels = w * h;
  if (!source.autoGenerateMipmaps) return pixels * 4;
  // Pixi caps the chain at the logical size. GL halves physical texels and
  // clamps a short axis to one until the longest axis reaches its last level.
  let longest = Math.min(Math.max(source.width, source.height), Math.max(w, h));
  while (longest >= 2) {
    w = Math.max(1, w >> 1);
    h = Math.max(1, h >> 1);
    pixels += w * h;
    longest *= 0.5;
  }
  return pixels * 4;
}

/** How much uploads in one frame (MB = 2^20 bytes). */
export const UPLOAD_POLICY = Object.freeze({
  /**
   * Bytes uploaded per frame in play. A catalog picture bigger than this
   * uploads only under a loader.
   */
  frameBytes: 4 * MB,
  /** Between levels, a single loose backdrop up to 1536 × 1024 can use a quiet frame. */
  backdropBytes: 6 * MB,
  /** A tablet's idle texture pool may otherwise displace a full batch of new pictures. */
  reclaimPoolBytes: 10 * MB,
});

// Two live stages can add four 4 MiB targets and two backdrop-sized first
// binds. Even with those targets reported, preserve room for fresh draws.
const CROSSFADE_RESERVE = 28 * MB;
const desktopBudgets = new WeakMap<WebGLRenderer, MemoryBudget>();
const DRAW_RESERVE = 2 * UPLOAD_POLICY.frameBytes;

/** A prop can take half a frame. Leave the other half to the first visible bind. */
export const PROP_BYTES = UPLOAD_POLICY.frameBytes / 2;

// A tablet can need the softened scene and a new actor on the same beat,
// including when a crossing resumes after a context loss.
function sceneReserve(renderer: WebGLRenderer) {
  if (!largeSurface(renderer)) return 0;
  const { width, height } = renderer.screen;
  return (
    Math.min(
      UPLOAD_POLICY.backdropBytes,
      Math.ceil(width) * Math.ceil(height) * 4,
    ) + PROP_BYTES
  );
}

/** Bind an opening sheet on desktop with room left for the live backdrop and a second full-screen pass. */
export function stageBitmap(
  budget: MemoryBudget,
  renderer: WebGLRenderer,
  source: TextureSource,
) {
  const { width, height } = renderer.canvas;
  const reserve = Math.max(CROSSFADE_RESERVE, 2 * width * height * 4);
  if (budget.used('gpu') + pictureGpuBytes(source) + reserve > budget.caps.gpu)
    return;
  if (!renderer.gl.isContextLost()) renderer.texture.initSource(source);
}

/** A speculative bind must leave space for the next draw or a second transfer. */
export function backdropFits(
  budget: MemoryBudget,
  renderer: WebGLRenderer,
  source: TextureSource,
  limit: number,
) {
  const room = budget.caps.gpu - budget.used('gpu');
  return (
    pictureGpuBytes(source) + Math.max(limit, sceneReserve(renderer)) <= room
  );
}

// A large pass can fill the pool before either stage has bound its backdrop.
function backdropReserve(pool: number) {
  return pool >= UPLOAD_POLICY.reclaimPoolBytes
    ? 2 * UPLOAD_POLICY.backdropBytes
    : 0;
}

/** Loose transfers in play must leave room for two first draws. A loader owns its whole frame. */
export function pictureRoom(budget: MemoryBudget, inPlay: boolean) {
  const free = budget.caps.gpu - budget.used('gpu');
  return inPlay ? free - backdropReserve(pooledBytes()) : free;
}

/** Leave the same GPU reserve as the next composite and keep the existing restore copies. */
export function canRaiseDetail(budget: MemoryBudget) {
  return (
    budget.used('gpu') + DRAW_RESERVE <= budget.caps.gpu &&
    budget.used('imageCopies') <= budget.caps.imageCopies
  );
}

/** The next two upload batches may overflow the phone's restore budget. */
function crowdedCopies(budget: MemoryBudget): boolean {
  return budget.used('imageCopies') + DRAW_RESERVE > budget.caps.imageCopies;
}

/** Count existing targets first. Only a live crossing can spend spare target room to close decodes. */
export function openingBill(
  budget: MemoryBudget,
  files: number,
  mode: 'opening' | 'crossfade' | 'standby',
  retired: number,
  renderer: WebGLRenderer,
): number {
  const used = budget.used('gpu');
  if (mode === 'opening') return used;
  // The next draw reclaims the sky filter and can bind a new actor or
  // demolition prop on the same frame. Small screens fit one batch.
  const frame = UPLOAD_POLICY.frameBytes;
  const draw =
    retired > frame
      ? retired + Math.max(frame, backdropReserve(retired))
      : frame;
  if (mode === 'crossfade' && crowdedCopies(budget))
    return used + Math.max(draw, sceneReserve(renderer));
  // Optional props must also leave one full batch for the last hit.
  const props = mode === 'standby' ? UPLOAD_POLICY.frameBytes : 0;
  return Math.max(
    files + CROSSFADE_RESERVE + props,
    used + Math.max(DRAW_RESERVE, draw),
  );
}

/** One tier cheaper; tier 3 is the cheapest. */
export const TIER_DOWN = {
  0: 1,
  1: 2,
  2: 3,
  3: 3,
} as const satisfies Record<Tier, Tier>;

/** The device-pixel share tiers 0, 1 and 2 keep; tier 3 draws 1 device px per CSS px. */
const TIER_SCALE = { 0: 1, 1: 0.85, 2: 0.7 } as const;

/**
 * Device pixels per CSS px at `tier`: min(dpr, maxDpr) at tier 0, 0.85×
 * and 0.7× of it at tiers 1 and 2, never below 1 CSS px (or the screen's
 * own ratio when that is lower), and 1 CSS px at tier 3.
 */
export function resolutionAt(tier: Tier, dpr: number, maxDpr: number): number {
  const full = Math.min(dpr, maxDpr);
  const floor = Math.min(1, full);
  if (tier === 3) return floor;
  return Math.max(floor, full * TIER_SCALE[tier]);
}

/**
 * GPU bytes of the textures idle in Pixi's TexturePool, which keeps every
 * texture returned to it (one bucket per size, format, scale mode and
 * flags) until cleared. Between frames every pooled texture is idle, so
 * this is what the pool holds. Throws an [AGENT FIX] Error when Pixi's pool
 * no longer keeps its textures where packages/render/src/pixi-patches.ts#poolBuckets reads them.
 */
export function pooledBytes(): number {
  let total = 0;
  for (const textures of poolBuckets()) total += listBytes(textures);
  return total;
}

function keepDesktopPool(renderer: WebGLRenderer, idle: number) {
  const budget = desktopBudgets.get(renderer);
  if (!budget || renderer.gl.isContextLost()) return false;
  const { width, height } = renderer.canvas;
  const reserve = Math.max(CROSSFADE_RESERVE, width * height * 4);
  budget.hold('render:pool', 'gpu', idle);
  if (budget.used('gpu') + reserve <= budget.caps.gpu) return true;
  budget.release('render:pool');
  return false;
}

/** Clear idle surfaces and their charge, unless a fresh attempt will reuse them within budget. */
export function finishLevel(budget: MemoryBudget, retry?: WebGLRenderer) {
  if (retry && keepDesktopPool(retry, pooledBytes())) return;
  TexturePool.clear(true);
  budget.release('render:pool');
}

/**
 * Between draws, release an oversized idle pool before or after a full-screen
 * pass or crossfade. The current renderer lets a desktop keep its hot surfaces
 * if the next pass and transition still fit. Return the bytes kept for reuse.
 */
export function reclaimLargeTargets(renderer?: WebGLRenderer): number {
  const idle = pooledBytes();
  if (idle < UPLOAD_POLICY.reclaimPoolBytes) return idle;
  if (renderer && keepDesktopPool(renderer, idle)) return idle;
  TexturePool.clear(true);
  return 0;
}

/** Count live resources and return how many pooled bytes the next draw may need again. */
export function measureGpu<Id extends string>(
  budget: MemoryBudget,
  scopes: ScopeTree<Id>,
  overlap?: WebGLRenderer,
): number {
  scopes.page.meter(budget);
  const before = pooledBytes();
  if (overlap && crowdedCopies(budget)) releaseIdleScreen(overlap);
  const idle = overlap ? reclaimLargeTargets() : before;
  budget.hold('render:pool', 'gpu', idle);
  return before - idle;
}

/** The tier changes only at fit. Keep the live bill current between loads, including after restore. */
export function watchDraws<Id extends string>(
  renderer: WebGLRenderer,
  budget: MemoryBudget,
  scopes: ScopeTree<Id>,
  mobile: boolean,
) {
  // Pixi omits the entire canvas text extension from sprite-only bundles.
  const captions = renderer.canvasText
    ? new CaptionMeter(renderer, budget, mobile)
    : undefined;
  renderer.runners.postrender.add({
    postrender() {
      captions?.trim();
      if (renderer.renderTarget.rootRenderTarget.isRoot)
        measureGpu(budget, scopes);
    },
  });
  if (mobile) fitPasses(renderer, budget, scopes);
  else desktopBudgets.set(renderer, budget);
}

// Caption textures are shared by equal text and style. Only their last
// release returns them to a pool, which on mobile also owns the canvases.
class CaptionMeter {
  private readonly budget: MemoryBudget;
  private readonly active = new Map<Texture, number>();
  private readonly local = new WeakSet<Texture>();
  private readonly captions: ReturnType<typeof observeCaptions>;
  private live = 0;
  private idle = 0;

  constructor(renderer: WebGLRenderer, budget: MemoryBudget, mobile: boolean) {
    this.budget = budget;
    this.captions = observeCaptions(renderer, mobile, this.get, this.put);
    if (!mobile) return;
    renderer.on('resize', this.clear);
    renderer.runners.contextChange.add({ contextChange: this.clear });
    renderer.runners.destroy.add({ destroy: this.clear });
  }

  private publish() {
    const bytes = this.live + this.idle;
    if (bytes) this.budget.hold('render:captions', 'gpu', bytes);
    else this.budget.release('render:captions');
  }

  private readonly clear = () => {
    this.captions.pool?.clear();
    this.idle = 0;
    this.publish();
  };

  trim() {
    // Keep one 512 × 96 line spare for changing numbers or names.
    if (this.idle > 512 * 96 * 4) this.clear();
  }

  private readonly get = (text: Text) => {
    const { take, pool } = this.captions;
    const fitted = text.style.filters ? null : pool;
    const texture = fitted ? fitted.use(take, text) : take(text);
    if (this.active.has(texture)) return texture;
    const size = pictureGpuBytes(texture.source);
    this.active.set(texture, size);
    if (this.local.has(texture)) this.idle -= size;
    if (fitted) this.local.add(texture);
    this.live += size;
    this.publish();
    return texture;
  };

  private readonly put = (texture: Texture) => {
    const { release, pool } = this.captions;
    const size = this.active.get(texture);
    if (size === undefined) return release(texture);
    this.active.delete(texture);
    this.live -= size;
    if (pool && this.local.has(texture)) {
      pool.use(release, texture);
      if (!texture.destroyed) this.idle += size;
    } else release(texture);
    this.publish();
  };
}

// Check both live owners and idle targets when a temporary composite first appears.
function fitPasses<Id extends string>(
  renderer: WebGLRenderer,
  budget: MemoryBudget,
  scopes: ScopeTree<Id>,
) {
  shareFilterTargets(renderer, (allowDraws) => {
    measureGpu(budget, scopes);
    return (
      budget.caps.gpu - budget.used('gpu') - (allowDraws ? DRAW_RESERVE : 0)
    );
  });
}

/** At a stage boundary, release screen-fitted targets without losing hot power-of-two buckets. */
export function releaseIdleScreen(renderer: WebGLRenderer): void {
  const { width, height } = renderer.canvas;
  for (const textures of poolBuckets()) {
    if (!Array.isArray(textures)) continue;
    const sample = textures[0];
    if (!(sample instanceof Texture)) continue;
    const { pixelWidth, pixelHeight } = sample.source;
    const wide = pixelWidth === width && !isPow2(width);
    const tall = pixelHeight === height && !isPow2(height);
    if (!wide && !tall) continue;
    TexturePool.removeScreen(renderer.uid);
    TexturePool.setScreenSize(renderer.uid, width, height, renderer.resolution);
    return;
  }
}

/** GPU bytes of the textures in one pool list. */
function listBytes(textures: unknown): number {
  if (!Array.isArray(textures)) return 0;
  let total = 0;
  for (const texture of textures)
    if (texture instanceof Texture) total += pictureGpuBytes(texture.source);
  return total;
}

/** Marks every render group under `stage` for a rebuild, so a new renderer builds its own instructions. */
export function rebuildGroups(stage: Container): void {
  const root: unknown = stage.renderGroup;
  if (root instanceof RenderGroup) mark(root);
}

function mark(group: RenderGroup): void {
  group.structureDidChange = true;
  for (const child of group.renderGroupChildren) mark(child);
}
