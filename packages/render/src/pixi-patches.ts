/**
 * Workarounds for Pixi bugs, each naming its upstream issue, and the reads
 * of Pixi's private fields that no public API replaces. Each is pinned by a
 * test in packages/render/tests/patches.test.ts that fails once Pixi fixes
 * the bug or moves the field, so the workaround goes with the change.
 * Nothing else patches Pixi or reads its private fields.
 */

import {
  CanvasPool,
  CanvasPoolClass,
  type Filter,
  GlLimitsSystem,
  type Size,
  Texture,
  TexturePool,
  TexturePoolClass,
  type TexturePoolRequest,
  type WebGLRenderer,
} from 'pixi.js';

/**
 * The most textures one batch samples (pixijs/pixijs#12336). Pixi compiles a
 * sampler branch per texture unit into the batcher and Graphics shaders, and
 * drivers that report 16 or 32 units compile those slowly or not at all.
 */
export const MAX_BATCH_TEXTURES = 8;

const PATCHED = Symbol.for('kiln.render.batch-cap');

/**
 * Wraps GlLimitsSystem.contextChange so maxBatchableTextures never passes
 * MAX_BATCH_TEXTURES (#12336). The limits system changes context before the
 * batcher and the Graphics adaptor compile their shaders, so they compile
 * with the cap at init and after every restore. Idempotent.
 */
export function installPatches(): void {
  const proto = GlLimitsSystem.prototype;
  if (Reflect.get(proto, PATCHED) === true) return;
  const original: unknown = Reflect.get(proto, 'contextChange');
  if (typeof original !== 'function')
    throw new Error(
      '[AGENT FIX]: pixi.js GlLimitsSystem lost contextChange, which packages/render/src/pixi-patches.ts wraps for #12336. Recheck the patch against the installed Pixi.',
    );
  Reflect.set(proto, 'contextChange', function capped(this: GlLimitsSystem) {
    Reflect.apply(original, this, []);
    this.maxBatchableTextures = Math.min(
      this.maxBatchableTextures,
      MAX_BATCH_TEXTURES,
    );
  });
  Reflect.set(proto, PATCHED, true);
}

/**
 * Throws an [AGENT FIX] Error unless the patches hold on `renderer`; the
 * host checks after every restore and recreate.
 */
export function checkPatches(renderer: WebGLRenderer): void {
  const cap = renderer.limits.maxBatchableTextures;
  if (cap > MAX_BATCH_TEXTURES)
    throw new Error(
      `[AGENT FIX]: the renderer batches ${cap} textures after a context change, over MAX_BATCH_TEXTURES (${MAX_BATCH_TEXTURES}); installPatches() in packages/render/src/pixi-patches.ts must run before any renderer inits.`,
    );
}

/**
 * The idle textures of Pixi's TexturePool, one list per bucket (size,
 * format, scale mode and flags). Pixi has no public API for them, so this
 * reads the private `_buckets` Map the pool keeps since Pixi 8.21. Throws an
 * [AGENT FIX] Error when the pool no longer keeps them there.
 */
export function poolBuckets(): Iterable<unknown> {
  const buckets: unknown = Reflect.get(TexturePool, '_buckets');
  if (!(buckets instanceof Map))
    throw new Error(
      '[AGENT FIX]: pixi.js TexturePool no longer keeps its idle textures in the _buckets Map that packages/render/src/pixi-patches.ts#poolBuckets reads for packages/render/src/meter.ts#pooledBytes. Read the installed TexturePool and read its idle textures where it keeps them now.',
    );
  return buckets.values();
}

// At 2×, a 7 MiB screen plus the common 512² and 512×1024 actor buckets
// reaches the 10 MiB reclaim threshold. Keep this choice stable across tiers.
const LARGE_AREA = (7 * 1024 * 1024) / (4 * 2 * 2);

type Plane = 'distant' | 'scene' | 'actor';
type Instruction = Parameters<WebGLRenderer['filter']['push']>[0];

/** The planes of Kiln passes, including effects that switch themselves on and off. */
export const filterPlanes = new WeakMap<Filter, Plane>();

/** A mobile screen large enough for ordinary sibling passes to crowd out a whole upload. */
export function largeSurface(renderer: WebGLRenderer) {
  const { width, height } = renderer.canvas;
  return (
    width * height >= LARGE_AREA * renderer.resolution * renderer.resolution
  );
}

// Pixi clips the scene in logical pixels, scales back and rounds outwards.
// At 1.7× a 1741 px canvas therefore needs a 1742 px paper pass. Give
// every sibling that same physical backing without clipping its last texel.
function scenePixels(physical: number, resolution: number) {
  return Math.ceil((physical / resolution) * resolution);
}

function idleFrame(w: number, h: number) {
  for (const bucket of poolBuckets()) {
    if (!Array.isArray(bucket)) continue;
    const first = bucket[0];
    if (
      first instanceof Texture &&
      first.source.pixelWidth === w &&
      first.source.pixelHeight === h
    )
      return true;
  }
  return false;
}

function swap<P extends object, K extends keyof P>(
  pool: P,
  key: K,
  value: P[K] | undefined,
): P[K] | undefined {
  const previous = Object.hasOwn(pool, key)
    ? Reflect.get(pool, key)
    : undefined;
  if (value) pool[key] = value;
  else Reflect.deleteProperty(pool, key);
  return previous;
}

class FilterTargets {
  private readonly renderer: WebGLRenderer;
  private readonly free: (allowDraws: boolean) => number;
  private readonly push: WebGLRenderer['filter']['push'];
  private readonly native = TexturePool.getOptimalSize.bind(TexturePool);
  private readonly shots = new WeakMap<Filter, number>();
  private edge = 0;
  private height = 0;
  private plane: Plane = 'actor';
  private soft = false;
  private fullShot = false;
  private clipped = 0;
  private accessory = 0;
  private reuseScreen = false;

  constructor(renderer: WebGLRenderer, free: (allowDraws: boolean) => number) {
    this.renderer = renderer;
    this.free = free;
    this.push = renderer.filter.push.bind(renderer.filter);
    renderer.on('resize', () => {
      this.edge = 0;
    });
  }

  private replaced(large: boolean) {
    // A pool already reclaimed at the shot boundary will need the
    // actor's nested filter back on the same draw as the new scene.
    return large && idleFrame(this.edge, this.height)
      ? this.edge * this.height * 4
      : -this.accessory;
  }

  private sceneResolution(filter: Filter, large: boolean) {
    const known = this.shots.get(filter);
    if (known !== undefined) return Math.min(known, this.renderer.resolution);
    const { canvas, resolution } = this.renderer;
    const full =
      scenePixels(canvas.width, resolution) *
      scenePixels(canvas.height, resolution) *
      4;
    const replaced = this.replaced(large);
    const inner = large
      ? this.clipped || Math.ceil(full / (resolution * resolution))
      : full;
    const tight = this.free(!large) + replaced < inner + full;
    // On a sharp shot the scene target itself can host the actors after
    // compositing. Retire their smaller backing once before allocating it.
    if (replaced > 0 && !tight && resolution > 1) TexturePool.clear(true);
    // Under pressure, stop keeping a second full set of actor buckets
    // beside the phone's sharp screen. Later poses reuse that screen.
    if (!large && tight && !this.reuseScreen) {
      this.reuseScreen = true;
      TexturePool.clear(true);
    }
    const chosen = tight ? 1 : resolution;
    this.shots.set(filter, chosen);
    return chosen;
  }

  private endShot(filter: Filter) {
    if (!this.shots.delete(filter)) return;
    // A fitted inner frame no longer serves any pass outside the tear.
    if (this.fullShot || (this.soft && largeSurface(this.renderer)))
      TexturePool.clear(true);
    this.soft = false;
    this.fullShot = false;
  }

  private startShot(filter: Filter, large: boolean) {
    const density = this.sceneResolution(filter, large);
    this.soft = density === 1;
    this.fullShot = large && density > 1;
    // A phone can reuse its full-screen backdrop for the shot itself.
    return large ? density : undefined;
  }

  private density(filter: Filter) {
    const large = largeSurface(this.renderer);
    if (this.plane === 'scene') return this.startShot(filter, large);
    const root = this.renderer.renderTarget.renderTarget.isRoot;
    if (this.plane === 'distant' && (large || (this.soft && !root))) return 1;
    return large || (this.reuseScreen && root) ? filter.resolution : undefined;
  }

  private readonly fit: typeof TexturePool.getOptimalSize = (
    width,
    height,
    resolution = 1,
  ) => {
    const size = this.native(width, height, resolution);
    const w = Math.ceil(width * resolution - 1e-6);
    const h = Math.ceil(height * resolution - 1e-6);
    const target = this.renderer.renderTarget.renderTarget;
    if (!target.isRoot && this.nested(size, w, h)) return size;
    if (this.plane === 'distant') this.clipped = w * h * 4;
    if (this.fullShot || !largeSurface(this.renderer))
      return this.screen(size, w, h);
    if (size.width * size.height < 512 * 512 || w > this.edge) return size;
    if (this.plane === 'actor' && target.isRoot) this.fitPose(h);
    if (h <= this.height) {
      size.width = this.edge;
      size.height = this.height;
    }
    return size;
  };

  // A tall accessory can push a silhouette beyond the current backing.
  // Grow a sixteenth of the long edge at a time. A tilt gets room to
  // finish without reserving the full crest or stashing each pose.
  private fitPose(height: number) {
    const tallest = Math.ceil(this.edge * 1.25);
    if (height <= this.height || height > tallest) return;
    const step = Math.ceil(this.edge / 16);
    const count = Math.ceil((height - this.height) / step);
    this.height = Math.min(tallest, this.height + count * step);
    TexturePool.clear(true);
  }

  private screen(size: Size, w: number, h: number) {
    const { canvas, resolution } = this.renderer;
    const width = scenePixels(canvas.width, resolution);
    const height = scenePixels(canvas.height, resolution);
    if (w <= width && h <= height) {
      size.width = width;
      size.height = height;
    }
    return size;
  }

  private nested(size: Size, w: number, h: number) {
    // The outer scene already borrowed the shared surface. The inner
    // backdrop has fixed clipped bounds and needs only its actual pixels.
    if (this.plane === 'distant' && (this.soft || this.fullShot)) {
      size.width = w;
      size.height = h;
      return true;
    }
    if (this.plane !== 'actor') return false;
    // A swinging accessory is smaller than the silhouette that contains it.
    const x = Math.ceil(this.edge / 2);
    const y = Math.ceil((this.edge * 5) / 8);
    if (w <= x && h <= y) {
      size.width = x;
      size.height = y;
    }
    this.accessory = Math.max(this.accessory, size.width * size.height * 4);
    return true;
  }

  readonly begin = (item: Instruction) => {
    const filters = item.filterEffect.filters;
    const filter = filters[0];
    if (
      !filter ||
      filters.length !== 1 ||
      !this.renderer.renderTarget.rootRenderTarget.isRoot
    )
      return this.push(item);
    const plane = filterPlanes.get(filter);
    if (!filter.enabled || !plane) {
      if (plane === 'scene') this.endShot(filter);
      return this.push(item);
    }
    const { width, height } = this.renderer.screen;
    const edge = Math.ceil(Math.max(width, height));
    if (edge !== this.edge) {
      this.clipped = 0;
      this.accessory = 0;
      // Wide screens need their full span for the sky but far less
      // height. Start with a three-quarter-height pose at 2×.
      this.height = Math.min(edge, Math.ceil(height * 1.5));
      this.edge = edge;
      this.reuseScreen = false;
    }
    this.plane = plane;
    const density = this.density(filter);
    if (density === undefined) return this.push(item);
    this.checkout(item, filter, density);
  };

  // Only the synchronous checkout needs custom sizing. Other renderers
  // and offscreen work such as a coat bake keep Pixi's normal policy.
  private checkout(
    item: Instruction,
    filter: Filter,
    density: Filter['resolution'],
  ) {
    const previous = swap(TexturePool, 'getOptimalSize', this.fit);
    const resolution = filter.resolution;
    filter.resolution = density;
    try {
      this.push(item);
    } finally {
      swap(TexturePool, 'getOptimalSize', previous);
      filter.resolution = resolution;
    }
  }
}

/**
 * Pixi 8.23 rounds each axis up independently. A single actor crossing
 * 1024 px on alternating axes leaves three large textures idle. Sibling
 * passes can share one backing when it fits both, even at different
 * resolutions. Pixi still owns the clipped frame, sampler, UVs and padding.
 */
export function shareFilterTargets(
  renderer: WebGLRenderer,
  free: (allowDraws: boolean) => number,
): void {
  renderer.filter.push = new FilterTargets(renderer, free).begin;
}

// Pixi 8.23 rounds both the raster and its upload to powers of two. For
// short captions just past 512 px, that can reserve a 1024 px line for
// every style. Both backings must match for WebGL's sub-image refresh.
function textSize(width: number, height: number, resolution = 1) {
  return {
    width: Math.ceil((width * resolution - 1e-6) / 16) * 16,
    height: Math.ceil((height * resolution - 1e-6) / 8) * 8,
  };
}

// A changing title can leave a dozen sizes idle. Keep the caption
// buckets separate so retiring them never discards the stage underneath.
function captionPool() {
  const canvases = new CanvasPoolClass();
  canvases.getOptimalSize = textSize;
  const draw = canvases.getOptimalCanvasAndContext.bind(canvases);
  const drop = canvases.returnCanvasAndContext.bind(canvases);
  const stock = new TexturePoolClass();
  stock.getOptimalSize = textSize;
  const requests: { getOptimalTexture(options: TexturePoolRequest): Texture } =
    TexturePool;
  const take = (options: TexturePoolRequest) =>
    stock.getOptimalTexture(options);
  const give = stock.returnTexture.bind(stock);
  function use<A, R>(run: (item: A) => R, item: A) {
    const canvas = swap(CanvasPool, 'getOptimalCanvasAndContext', draw);
    const restore = swap(CanvasPool, 'returnCanvasAndContext', drop);
    const get = swap(requests, 'getOptimalTexture', take);
    const put = swap(TexturePool, 'returnTexture', give);
    try {
      return run(item);
    } finally {
      swap(CanvasPool, 'getOptimalCanvasAndContext', canvas);
      swap(CanvasPool, 'returnCanvasAndContext', restore);
      swap(requests, 'getOptimalTexture', get);
      swap(TexturePool, 'returnTexture', put);
    }
  }
  function clear() {
    canvases.clear();
    stock.clear(true);
  }
  return { clear, use };
}

/** Route managed texture reference changes through the meter. A desktop
 * continues to borrow Pixi's ordinary buckets. */
export function observeCaptions(
  renderer: WebGLRenderer,
  mobile: boolean,
  get: WebGLRenderer['canvasText']['getManagedTexture'],
  put: WebGLRenderer['canvasText']['returnTexture'],
) {
  const system = renderer.canvasText;
  const take = system.getManagedTexture.bind(system);
  const release = system.returnTexture.bind(system);
  system.getManagedTexture = get;
  system.returnTexture = put;
  return { take, release, pool: mobile ? captionPool() : null };
}
