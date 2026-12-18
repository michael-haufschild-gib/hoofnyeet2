/**
 * Workarounds for Pixi bugs, each naming its upstream issue, and the reads
 * of Pixi's private fields that no public API replaces. Each is pinned by a
 * test in packages/render/tests/patches.test.ts that fails once Pixi fixes
 * the bug or moves the field, so the workaround goes with the change.
 * Nothing else patches Pixi or reads its private fields.
 */

import { GlLimitsSystem, TexturePool, type WebGLRenderer } from 'pixi.js';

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
