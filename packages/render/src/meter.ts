/**
 * What the render host meters and how tiers draw: the texture pool's bytes,
 * the resolution of each tier, and forcing a rebuild of the stage's
 * instructions for a new renderer.
 */

import type { Tier } from '@kiln/core';
import { type Container, RenderGroup, Texture, TexturePool } from 'pixi.js';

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
 * size it ever handed out (power-of-two keys) until cleared. Between frames
 * every pooled texture is idle, so this is what the pool holds. Throws an
 * [AGENT FIX] Error when Pixi's pool no longer keeps its textures where
 * this reads them.
 */
export function pooledBytes(): number {
  const pool: unknown = Reflect.get(TexturePool, '_texturePool');
  if (typeof pool !== 'object' || pool === null)
    throw new Error(
      '[AGENT FIX]: pixi.js TexturePool no longer keeps _texturePool, which packages/render/src/meter.ts#pooledBytes meters. Read the installed TexturePool and meter its textures again.',
    );
  let total = 0;
  for (const textures of Object.values(pool)) total += listBytes(textures);
  return total;
}

/** GPU bytes of the textures in one pool list. */
function listBytes(textures: unknown): number {
  if (!Array.isArray(textures)) return 0;
  let total = 0;
  for (const texture of textures)
    if (texture instanceof Texture)
      total += texture.source.pixelWidth * texture.source.pixelHeight * 4;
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
