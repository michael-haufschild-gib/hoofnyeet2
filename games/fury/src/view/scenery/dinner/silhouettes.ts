import { MeshSimple, type Container } from 'pixi.js';
import type { BanquetArt } from './pieces';

// Convex bounds in the original cut pieces, with room for the atlas' bilinear fringe.
// The bell alone would cover a third of the playfield on a portrait phone as a quad.
const OUTLINE = {
  cloche: [
    608, 308, 608, 334, 606, 338, 553, 391, 55, 391, 4, 340, 0, 332, 0, 300, 40,
    220, 255, 5, 355, 5, 558, 208,
  ],
  roast: [
    164, 0, 329, 0, 381, 52, 392, 74, 392, 88, 339, 194, 326, 207, 38, 207, 11,
    180, 10, 178, 10, 172, 28, 136,
  ],
  'near drumstick': [
    36, 0, 85, 0, 151, 66, 171, 106, 171, 128, 165, 140, 106, 199, 99, 199, 30,
    130, 0, 70, 0, 50, 14, 22,
  ],
  'far drumstick': [
    112, 62, 112, 88, 111, 90, 95, 106, 37, 106, 7, 76, 2, 66, 2, 40, 8, 28, 35,
    1, 74, 1, 89, 16,
  ],
  head: [
    141, 100, 23, 100, 11, 88, 0, 66, 0, 50, 46, 4, 106, 4, 150, 48, 158, 64,
    158, 70, 145, 96,
  ],
  tray: [396, 89, 396, 108, 0, 108, 0, 66, 11, 55, 67, 36, 237, 36],
} as const;

/** Static triangle fans keep the sheet batchable. The pose only moves the joint. */
export function banquetCutout(
  owner: Container,
  parts: BanquetArt,
  name: keyof typeof OUTLINE,
  x: number,
  y: number,
  px: number,
  py: number,
) {
  const texture = parts.frame(name);
  const vertices = new Float32Array(OUTLINE[name]);
  const uvs = new Float32Array(vertices.length);
  for (const [i, v] of vertices.entries())
    uvs[i] = v / (i % 2 === 0 ? texture.width : texture.height);
  const indices = new Uint32Array((vertices.length / 2 - 2) * 3);
  for (let i = 0; i < indices.length; i += 3) {
    indices[i] = 0;
    indices[i + 1] = i / 3 + 1;
    indices[i + 2] = i / 3 + 2;
  }
  const mesh = new MeshSimple({ texture, label: name, vertices, uvs, indices });
  mesh.autoUpdate = false;
  mesh.position.set(x, y);
  mesh.pivot.set(px, py);
  const geometry = mesh.geometry;
  geometry.batchMode = 'batch';
  mesh.once('destroyed', () => geometry.destroy(true));
  return owner.addChild(mesh);
}
