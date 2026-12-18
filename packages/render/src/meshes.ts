/**
 * Meshes drawn on the kit's MESH_VERTEX: the unit quad their fragments
 * paint inside, and a warm-up that compiles a mesh's pipeline before the
 * frame that first shows it.
 */

import {
  Mesh,
  MeshGeometry,
  Rectangle,
  type Renderer,
  type Shader,
} from 'pixi.js';

/**
 * A one-by-one quad with its corner at (`left`, `top`) in local units and
 * UVs from 0 to 1 across it: -0.5 centres an axis, 0 roots it. Scale the
 * mesh to world units; the caller destroys the geometry, which meshes
 * sharing it only borrow.
 */
export function unitQuad(left: number, top: number): MeshGeometry {
  const geometry = new MeshGeometry({
    positions: new Float32Array([
      left,
      top,
      left + 1,
      top,
      left + 1,
      top + 1,
      left,
      top + 1,
    ]),
    uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
    // MeshGeometry takes only Uint32Array indices; starting empty lets the
    // 16-bit ones below set the buffer's byte size.
    indices: new Uint32Array(0),
  });
  geometry.indexBuffer.data = new Uint16Array([0, 1, 2, 0, 2, 3]);
  return geometry;
}

/**
 * Compiles `mesh`'s shader pipeline on `renderer` by drawing a copy of it
 * into a 2 px scratch texture, so the first frame that shows it does not
 * stall on the compile. It leaves `mesh`, its place in the scene, its
 * geometry and its shader as they were.
 */
export function warmMesh(
  renderer: Renderer,
  mesh: Mesh<MeshGeometry, Shader>,
): void {
  const probe = new Mesh({ geometry: mesh.geometry, shader: mesh.shader });
  try {
    renderer
      .generateTexture({
        target: probe,
        frame: new Rectangle(-1, -1, 2, 2),
        resolution: 8,
      })
      .destroy(true);
  } finally {
    // Mesh.destroy() frees neither the borrowed geometry nor the shader.
    probe.destroy();
  }
}
