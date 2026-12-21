import { definePass } from '../../../../../packages/render/src/index';

/** A small four-tap blur and luminance-preserving colour reduction for the distant plane. */
export const DISTANT_BACKDROP = definePass({
  id: 'fury-distant-backdrop',
  essential: true,
  plane: 'distant',
  precision: 'highp',
  uniforms: {},
  mode: () => 'full',
  glsl: `uniform vec4 uInputClamp;
vec4 readAt(vec2 offset) {
  return texture(uTexture, clamp(vTextureCoord + offset, uInputClamp.xy, uInputClamp.zw));
}
void main() {
  vec2 d = vSize.zw * 0.20;
  vec4 sampleColor = (readAt(d) + readAt(-d) +
    readAt(vec2(d.x, -d.y)) + readAt(vec2(-d.x, d.y))) * 0.25;
  float luma = dot(sampleColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  finalColor = vec4(mix(sampleColor.rgb, vec3(luma), 0.20), sampleColor.a);
}
`,
});
