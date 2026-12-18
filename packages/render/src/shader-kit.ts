/**
 * The shader kit every pass is written against: one vertex stage for
 * filters, one for meshes, the fragment header definePass puts before a
 * pass's GLSL, and snippets a pass may paste in. All GLSL ES 3.00.
 */

/**
 * The vertex stage of every pass. It maps the filter quad to clip space and
 * hands the fragment stage four varyings: vTextureCoord (where to sample
 * uTexture), vUnit (0 to 1 across the filtered area, the space effects are
 * shaped in), vScale (vUnit to texture coordinates: sample at unit * vScale)
 * and vSize (the output area in px in .xy, one input texel in texture
 * coordinates in .zw). Uniforms stay in this stage only: a uniform declared
 * in both stages at different precisions fails to link.
 */
export const PASS_VERTEX = `in vec2 aPosition;
out vec2 vTextureCoord;
out vec2 vUnit;
out vec2 vScale;
out vec4 vSize;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;
void main() {
  vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
  position.y = position.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
  gl_Position = vec4(position, 0.0, 1.0);
  vScale = uOutputFrame.zw * uInputSize.zw;
  vTextureCoord = aPosition * vScale;
  vUnit = aPosition;
  vSize = vec4(uOutputFrame.zw, uInputSize.zw);
}
`;

/**
 * The vertex stage of a mesh whose fragment paints its own shape inside a
 * unit square (unitQuad): it hands the fragment vUV, 0 to 1 across the
 * quad, and vColor, the world and node tint and alpha together, which the
 * fragment multiplies its colour by. Pixi's mesh bindings feed it.
 */
export const MESH_VERTEX = `in vec2 aPosition;
in vec2 aUV;
out vec2 vUV;
out vec4 vColor;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform vec4 uWorldColorAlpha;
uniform vec4 uColor;
void main() {
  vec3 p = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0);
  gl_Position = vec4(p.xy, 0.0, 1.0);
  vUV = aUV;
  vColor = uWorldColorAlpha * uColor;
}
`;

/**
 * What definePass writes before a pass's own GLSL: the version, KILN_CHEAP
 * defined as 1 in the cheap variant, the varyings of PASS_VERTEX, the
 * output finalColor and the input picture uTexture. Pixi inserts the
 * precision line (the pass's precision, mediump by default) after the
 * version.
 */
export function passHeader(cheap: boolean): string {
  return `#version 300 es
${cheap ? '#define KILN_CHEAP 1\n' : ''}in vec2 vTextureCoord;
in vec2 vUnit;
in vec2 vScale;
in vec4 vSize;
out vec4 finalColor;
uniform sampler2D uTexture;
`;
}

/** GLSL snippets a pass pastes into its source before using them. */
export const PASS_GLSL = Object.freeze({
  /**
   * float hash(vec2 p): a lattice hash in [0, 1). Its multipliers stay
   * small so it keeps its noise at mediump, where large ones round to
   * whole numbers and leave no noise at all.
   */
  hash: `float hash(vec2 p) {
  vec2 q = fract(p * vec2(0.1031, 0.11369));
  float h = fract(dot(q, q.yx + vec2(3.17, 4.37)));
  return fract(h * (h + 7.31));
}
`,
  /**
   * float noise(vec2 p), value noise in [0, 1), and float fbm(vec2 p),
   * three octaves of it summing to under 1. Needs hash first.
   */
  noise: `float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float n = 0.0;
  float a = 0.56;
  for (int i = 0; i < 3; i++) {
    n += a * noise(p);
    p = p * 2.7 + vec2(3.1, 8.7);
    a *= 0.47;
  }
  return n;
}
`,
});
