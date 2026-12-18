/**
 * What each attachment of a skin draws, built once per skin: a region is a
 * sprite, a sliced limb a four-corner mesh along its bone, and points and
 * hulls draw nothing.
 */

import type { Attachment, RegionAttachment, SlicedAttachment } from '@kiln/rig';
import { type Container, MeshSimple, Sprite, type Texture } from 'pixi.js';

/** The texture of each frame an attachment names. */
export type ArtLookup = (frame: string) => Texture;

/** Two triangles over the four corners a sliced strip is cut into. */
const QUAD = [0, 1, 2, 0, 2, 3] as const;

/**
 * A sprite of `a`'s image: its pivot (a fraction of its size, as Pixi's
 * anchor) at (x, y) in the bone's axes, turned by its rotation and sized
 * w by h from the texture's frame size.
 */
function regionSprite(
  a: RegionAttachment,
  texture: Texture,
  label: string,
): Sprite {
  const sprite = new Sprite({ texture, label });
  sprite.anchor.set(a.pivot[0], a.pivot[1]);
  sprite.position.set(a.x, a.y);
  sprite.rotation = a.rotation;
  sprite.setSize(a.w, a.h);
  return sprite;
}

/**
 * A mesh of the strip from `a.from` to `a.to` (px in the frame), a.w px
 * wide, laid along the bone from its origin to its tip (`length` px): the
 * strip's direction maps to the bone's x axis and its left side, looking
 * along it in y-down axes, to the bone's negative y.
 */
function slicedMesh(
  a: SlicedAttachment,
  length: number,
  texture: Texture,
  label: string,
): MeshSimple {
  const [fx, fy] = a.from;
  const [tx, ty] = a.to;
  const run = Math.sqrt((tx - fx) * (tx - fx) + (ty - fy) * (ty - fy));
  const nx = (-(ty - fy) / run) * (a.w / 2);
  const ny = ((tx - fx) / run) * (a.w / 2);
  const u = 1 / texture.frame.width;
  const v = 1 / texture.frame.height;
  const half = a.w / 2;
  const mesh = new MeshSimple({
    texture,
    label,
    vertices: new Float32Array([
      0,
      -half,
      length,
      -half,
      length,
      half,
      0,
      half,
    ]),
    uvs: new Float32Array([
      (fx - nx) * u,
      (fy - ny) * v,
      (tx - nx) * u,
      (ty - ny) * v,
      (tx + nx) * u,
      (ty + ny) * v,
      (fx + nx) * u,
      (fy + ny) * v,
    ]),
    indices: new Uint32Array(QUAD),
  });
  mesh.autoUpdate = false;
  return mesh;
}

/**
 * The display object of attachment `a` on a bone `length` px long, in
 * the bone's axes, hidden until a pose shows it; null for one that draws
 * nothing (a point or a hull).
 */
export function attachmentView(
  a: Attachment,
  length: number,
  art: ArtLookup,
  label: string,
): Container | null {
  const made =
    a.type === 'region'
      ? regionSprite(a, art(a.frame), label)
      : a.type === 'sliced'
        ? slicedMesh(a, length, art(a.frame), label)
        : null;
  if (made !== null) made.visible = false;
  return made;
}

/**
 * Frees what attachmentView made, a mesh's geometry and its buffers
 * included (Pixi's Mesh.destroy leaves them); never the texture, which
 * belongs to the art.
 */
export function freeAttachmentView(view: Container): void {
  const geometry = view instanceof MeshSimple ? view.geometry : null;
  view.destroy();
  geometry?.destroy(true);
}
