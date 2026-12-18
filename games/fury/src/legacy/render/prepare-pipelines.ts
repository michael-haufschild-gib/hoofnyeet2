import {
  Mesh,
  Rectangle,
  type Renderer,
  type MeshGeometry,
  type Shader,
} from 'pixi.js';

/**
 * Compiles the mesh's shader pipeline by rendering a borrowed copy into a tiny
 * throwaway texture, so the first real frame does not stall. It never touches
 * `source` or its place in the scene, and the probe deliberately leaves the
 * borrowed geometry and shader alive for the caller to dispose.
 */
export function prepareMesh(
  renderer: Renderer,
  source: Mesh<MeshGeometry, Shader>,
) {
  const probe = new Mesh({ geometry: source.geometry, shader: source.shader });
  try {
    renderer
      .generateTexture({
        target: probe,
        frame: new Rectangle(-1, -1, 2, 2),
        resolution: 8,
      })
      .destroy(true);
  } finally {
    // Mesh.destroy does not own the borrowed geometry or shader.
    probe.destroy();
  }
}
