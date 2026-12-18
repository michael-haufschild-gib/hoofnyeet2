import { Mesh, Shader, type ShaderFromResources } from 'pixi.js';
import {
  MESH_VERTEX,
  unitQuad,
} from '../../../../../packages/render/src/index';

/**
 * A rotating effect in its own UVs. High precision keeps the plasma's
 * stripes and the Sun's fire noise stable along a long arc.
 */
export function centredEffect(
  label: 'solar-disc' | 'plasma' | 'accretion',
  fragment: string,
  resources: NonNullable<ShaderFromResources['resources']>,
) {
  const geometry = unitQuad(-0.5, -0.5);
  const shader = Shader.from({
    gl: { vertex: MESH_VERTEX, fragment, preferredFragmentPrecision: 'highp' },
    resources,
  });
  const mesh = new Mesh({ label, geometry, shader });
  // Mesh borrows both. Other live instances still share the program.
  mesh.once('destroyed', () => {
    shader.destroy();
    geometry.destroy(true);
  });
  return mesh;
}
