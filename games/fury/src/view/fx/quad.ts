import { Mesh, type Renderer, Shader, type ShaderFromResources } from 'pixi.js';
import {
  type GpuOwner,
  MESH_VERTEX,
  unitQuad,
  warmMesh,
} from '../../../../../packages/render/src/index';

/**
 * A rotating effect in its own UVs. High precision keeps the plasma's
 * stripes and the Sun's fire noise stable along a long arc.
 */
export function centredEffect(
  label:
    | 'solar-disc'
    | 'plasma'
    | 'accretion'
    | 'torn-sky'
    | 'combat-ink'
    | 'sky-strip'
    | 'fury-lens',
  fragment: string,
  resources: NonNullable<ShaderFromResources['resources']>,
  preferredFragmentPrecision: 'highp' | 'mediump' = 'highp',
) {
  const geometry = unitQuad(-0.5, -0.5);
  const shader = Shader.from({
    gl: { vertex: MESH_VERTEX, fragment, preferredFragmentPrecision },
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

/** Screen-space quads compile under the loading screen and again on context recovery. */
export abstract class ArenaQuad implements GpuOwner {
  abstract readonly view: ReturnType<typeof centredEffect>;

  get label() {
    return this.view.label;
  }

  bytes() {
    return (
      16 * Float32Array.BYTES_PER_ELEMENT + 6 * Uint16Array.BYTES_PER_ELEMENT
    );
  }

  prepare(renderer: Renderer) {
    warmMesh(renderer, this.view);
  }

  restore(renderer: Renderer) {
    this.prepare(renderer);
  }

  dispose() {
    this.view.destroy();
  }

  protected cover(width: number, height: number) {
    this.view.position.set(width / 2, height / 2);
    this.view.scale.set(width, height);
  }
}
