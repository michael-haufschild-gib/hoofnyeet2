import type { Texture } from 'pixi.js';
import {
  definePass,
  type GpuScope,
} from '../../../../../packages/render/src/index';
import {
  bake,
  type BakeHost,
} from '../../../../../packages/rig-pixi/src/index';

/**
 * Strips the colour out of a picture so it can be tinted any colour. Full
 * at every tier and essential: a bake drawn with it off would keep the
 * picture's own colour.
 */
const BLANCH = definePass({
  id: 'fury-blanch',
  essential: true,
  glsl: `void main() {
  vec4 source = texture(uTexture, vTextureCoord);
  vec3 c = source.rgb / max(source.a, 0.0001);
  float light = max(c.r, max(c.g, c.b));
  finalColor = vec4(vec3(0.42 + 0.58 * light) * source.a, source.a);
}
`,
  uniforms: {},
  mode: () => 'full',
});

/**
 * A pale copy of a picture, baked on `host` into a target `scope` owns,
 * drawn again after a lost context and when the picture swaps in: its
 * shading is kept and its colour is gone, so a tint can make blood of any
 * colour, or green code, out of it. It is freed with `scope`.
 */
export function blanch(host: BakeHost, scope: GpuScope, texture: Texture) {
  return bake(host, scope, texture, BLANCH);
}
