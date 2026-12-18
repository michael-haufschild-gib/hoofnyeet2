import { definePass } from '../../../../../packages/render/src/index';
import { PONIES } from '../../content/ponies';
import type { PonyCoat } from '../../rigs/pony';

/**
 * The coat recolour: fur and mane painted in a coat's colours, keeping the
 * ink, the eyes, the helmet and the painted shading. The pony bakes each of
 * its pictures through it once per coat (games/fury/src/view/pony/coats.ts)
 * instead of filtering every part every frame, so it is essential and full
 * at every tier: a bake costs one draw, and a coat never falls back.
 */
export const PONY_PALETTE = definePass({
  id: 'pony-palette',
  essential: true,
  glsl: `uniform vec3 uMane;
uniform vec3 uCoat;
void main() {
  vec4 source = texture(uTexture, vTextureCoord);
  vec3 c = source.rgb / max(source.a, 0.0001);
  float warm = smoothstep(0.03, 0.14, c.r - c.g);
  float hair = warm * smoothstep(0.015, 0.075, c.g - c.b) * (1.0 - smoothstep(0.65, 0.88, c.g)) * smoothstep(0.18, 0.35, c.r);
  float fur = smoothstep(0.48, 0.78, c.g) * smoothstep(0.18, 0.42, c.b) * smoothstep(-0.02, 0.07, c.r - c.b);
  float light = dot(c, vec3(0.3, 0.59, 0.11));
  vec3 hairColor = mix(uMane * 0.32, uMane, smoothstep(0.15, 0.7, light));
  hairColor = mix(hairColor, vec3(1.0), smoothstep(0.7, 0.95, light) * 0.6);
  vec3 furColor = uCoat * clamp(light / 0.88, 0.0, 1.12);
  c = mix(c, furColor, fur * 0.93);
  c = mix(c, hairColor, hair);
  finalColor = vec4(c * source.a, source.a);
}
`,
  uniforms: {
    uMane: { value: [1, 0.39, 0.12], type: 'vec3<f32>' },
    uCoat: { value: [1, 0.9, 0.7], type: 'vec3<f32>' },
  },
  mode: () => 'full',
});

/**
 * The palette's uniforms for `coat`: its mane and coat colours from
 * games/fury/src/content/ponies.ts. Throws a RangeError for a coat no pony
 * there wears.
 */
export function coatColours(coat: PonyCoat) {
  const pony = PONIES.find((entry) => entry.id === coat);
  if (pony === undefined)
    throw new RangeError(
      `no pony in games/fury/src/content/ponies.ts wears the coat ${coat}`,
    );
  return { uMane: [...pony.mane], uCoat: [...pony.coat] };
}
