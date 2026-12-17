/**
 * The page side of the render specs: losing a host's context the way a
 * browser does, waiting for its events, and reading back what it drew.
 */

import { TexturePool } from 'pixi.js';
import type { RenderEvent, RenderHost } from '../../src/index.ts';

/** WEBGL_lose_context of the host's context now; taken before a loss, which hides it. */
export function loseExtension<Id extends string, G extends string>(
  host: RenderHost<Id, G>,
): WEBGL_lose_context {
  const ext = host.renderer.gl.getExtension('WEBGL_lose_context');
  if (ext === null) throw new Error('this engine has no WEBGL_lose_context');
  return ext;
}

/** Resolves on the host's next `event`, rejects on 'failed'. */
export function next<Id extends string, G extends string>(
  host: RenderHost<Id, G>,
  event: RenderEvent,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const stop = [
      host.on(event, () => {
        for (const off of stop) off();
        resolve();
      }),
      host.on('failed', () => {
        for (const off of stop) off();
        reject(new Error(`the host failed: ${host.failure}`));
      }),
    ];
  });
}

/**
 * Waits for the task after the one that dispatched webglcontextlost: the
 * browser allows restoreContext only once that dispatch has returned, and
 * promise callbacks run inside it.
 */
export function afterLoss(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** Draws the stage now and hashes the drawing buffer (FNV-1a over every byte), read in the same task. */
export function draw<Id extends string, G extends string>(
  host: RenderHost<Id, G>,
): { hash: string; lit: number } {
  host.invalidate();
  host.render();
  const gl = host.renderer.gl;
  const pixels = new Uint8Array(
    gl.drawingBufferWidth * gl.drawingBufferHeight * 4,
  );
  gl.readPixels(
    0,
    0,
    gl.drawingBufferWidth,
    gl.drawingBufferHeight,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    pixels,
  );
  let hash = 2166136261;
  let lit = 0;
  for (let i = 0; i < pixels.length; i += 1) {
    hash = Math.imul(hash ^ (pixels[i] ?? 0), 16777619) >>> 0;
    if (i % 4 === 0 && (pixels[i] ?? 0) > 16) lit += 1;
  }
  return { hash: hash.toString(16), lit };
}

/** Bytes of the textures idle in Pixi's TexturePool. */
export function pooled(): number {
  const pool: unknown = Reflect.get(TexturePool, '_texturePool');
  let total = 0;
  for (const list of Object.values(pool ?? {}))
    for (const texture of Array.isArray(list) ? list : [])
      total += texture.source.pixelWidth * texture.source.pixelHeight * 4;
  return total;
}

/** Counts textures the host's context creates and deletes from now. */
export function countTextures<Id extends string, G extends string>(
  host: RenderHost<Id, G>,
): () => number {
  const gl = host.renderer.gl;
  let live = 0;
  const create = gl.createTexture.bind(gl);
  const remove = gl.deleteTexture.bind(gl);
  gl.createTexture = () => {
    live += 1;
    return create();
  };
  gl.deleteTexture = (texture) => {
    live -= 1;
    remove(texture);
  };
  return () => live;
}
