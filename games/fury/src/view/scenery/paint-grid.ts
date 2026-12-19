import { MeshSimple, type Texture } from 'pixi.js';

type GutPatch = 'folds' | 'bile' | 'nave' | 'gut-string' | 'zipper';

/** Dimensions and texture of the source painting, before downsampling or stage transforms. */
export interface PaintSource {
  readonly picture: Texture;
  readonly width: number;
  readonly height: number;
}

/** Fraction of a cycle completed since the last release, including when winding back.
 * @hot
 */
export function paintCycle(t: number) {
  return t - Math.floor(t);
}

/**
 * Each patch borrows the painted material. Batch with the scenery even
 * beyond Pixi's default 100 vertices, and return only our geometry at exit.
 */
export function paintGrid(
  texture: Texture,
  label:
    | 'runoff'
    | 'spindrift'
    | 'spray'
    | 'swell'
    | 'pennants'
    | 'lifering'
    | 'flush-pipe'
    | 'splashdown'
    | GutPatch
    | 'steam'
    | 'candy-ovens'
    | 'chimneys'
    | 'peppermint'
    | 'crumbs'
    | 'snout'
    | 'eyelid'
    | 'ears'
    | 'falls'
    | 'lava'
    | 'magma'
    | 'mint-shadow'
    | 'pipes'
    | 'keyboard'
    | 'velvet'
    | 'trumpet'
    | 'eruption'
    | 'wheel'
    | 'claw'
    | 'tideline'
    | 'breeze'
    | 'passenger'
    | 'coach'
    | 'molars'
    | 'tag'
    | 'chicken-house'
    | 'cream'
    | 'boats'
    | 'mail'
    | 'ribbon'
    | 'mill'
    | 'distance'
    | 'pleats'
    | 'headland'
    | 'treat',
  across: number,
  down: number,
  count: number,
  alpha: number,
) {
  const stride = across + 1;
  const size = stride * (down + 1);
  const indices = new Uint32Array(across * down * count * 6);
  let at = 0;
  for (let j = 0; j < count; j += 1) {
    for (let y = 0; y < down; y += 1) {
      for (let x = 0; x < across; x += 1) {
        const a = j * size + y * stride + x;
        indices[at++] = a;
        indices[at++] = a + 1;
        indices[at++] = a + stride;
        indices[at++] = a + 1;
        indices[at++] = a + stride + 1;
        indices[at++] = a + stride;
      }
    }
  }
  const vertices = new Float32Array(2 * count * size);
  const uvs = new Float32Array(vertices.length);
  const mesh = new MeshSimple({
    texture,
    label,
    alpha,
    vertices,
    uvs,
    indices,
  });
  const geometry = mesh.geometry;
  geometry.batchMode = 'batch';
  mesh.once('destroyed', () => geometry.destroy(true));
  return mesh;
}
