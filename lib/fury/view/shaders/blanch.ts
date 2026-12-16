import { Filter, Sprite, type Renderer, type Texture } from 'pixi.js';
import { FILTER_VERTEX } from './vertex';

/** Strips the colour out of a picture so it can be tinted any colour. */
function blanchFilter() {
  return Filter.from({
    gl: {
      vertex: FILTER_VERTEX,
      fragment: `
        in vec2 vTextureCoord;
        out vec4 finalColor;
        uniform sampler2D uTexture;
        void main() {
          vec4 source = texture(uTexture, vTextureCoord);
          vec3 c = source.rgb / max(source.a, 0.0001);
          float light = max(c.r, max(c.g, c.b));
          finalColor = vec4(vec3(0.42 + 0.58 * light) * source.a, source.a);
        }
      `,
    },
    resources: {},
  });
}

/**
 * A pale copy of a picture, baked once: its shading is kept and its colour is
 * gone, so a tint can make blood of any colour, or green code, out of it.
 * The caller owns the result and destroys it.
 */
export function blanch(renderer: Renderer, texture: Texture) {
  const sprite = new Sprite(texture);
  sprite.filters = [blanchFilter()];
  const baked = renderer.generateTexture(sprite);
  sprite.destroy();
  return baked;
}
