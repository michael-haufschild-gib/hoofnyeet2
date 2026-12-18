import type { Filter } from 'pixi.js';
import type { Scope } from '../../../../../packages/core/src/index';
import {
  definePass,
  type RenderHost,
  unownedPass,
} from '../../../../../packages/render/src/index';

/**
 * The fire's fragment. `at` is the output pixel and `px` one input texel in
 * texture coordinates, both from the kit's vSize, which keeps uInputSize in
 * the vertex stage alone.
 */
const FRAGMENT = `uniform vec4 uInputClamp;
uniform vec4 uAura;
uniform vec4 uReach;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
}
float body(vec2 uv) {
  return texture(uTexture, clamp(uv, uInputClamp.xy, uInputClamp.zw)).a;
}

vec3 rainbow(float hue) {
  return 0.55 + 0.45 * cos(6.2832 * (hue + vec3(0.0, 0.33, 0.67)));
}

void main() {
  vec2 px = vSize.zw;
  vec2 at = vUnit * vSize.xy;
  vec4 base = texture(uTexture, vTextureCoord);
  float t = uAura.x;
  float rage = uAura.z;
  float flare = min(1.0, uAura.w);
  float reach = uReach.x;
  // Height above the silhouette: 0 on the hide, 1 where the tallest flame ends.
  float h = 1.0;
  for (int i = 20; i >= 1; i--) {
    float k = float(i) / 20.0;
    float lean = sin(k * 5.0 + t * 7.0 + at.x * 0.04) * k * reach * 0.12;
    if (body(vTextureCoord + vec2(lean, k * reach) * px) > 0.5) h = k;
  }
  // Each column burns to its own height, so the fire comes out in tongues.
  float x = at.x + sin(h * 6.0 + t * 9.0) * 5.0 * h;
  float tongue = 0.25 + 0.45 * noise(vec2(x * 0.075, t * 2.6))
    + 0.25 * noise(vec2(x * 0.21, t * 4.3 + 7.0));
  float tip = tongue - h;
  float fire = smoothstep(0.0, 0.05, tip) * step(h, 0.999);
  float core = clamp(tip / tongue, 0.0, 1.0);
  // Three flat bands, like fire drawn with marker pens.
  vec3 ember = mix(vec3(0.95, 0.16, 0.05), vec3(1.0, 0.55, 0.06), smoothstep(0.25, 0.31, core));
  ember = mix(ember, vec3(1.0, 0.93, 0.4), smoothstep(0.55, 0.61, core));
  vec3 plasma = rainbow(floor(core * 4.0) * 0.17 - t * 1.3);
  plasma = mix(plasma, vec3(1.0), smoothstep(0.72, 0.78, core));
  vec3 flame = mix(mix(ember, plasma, rage), vec3(1.0), flare);
  // A hard rim all the way round, so it still reads against a busy crowd.
  float rim = 0.0;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7854;
    rim = max(rim, body(vTextureCoord + vec2(cos(a), sin(a)) * uReach.y * px));
  }
  rim *= 0.55 + 0.45 * rage + flare;
  vec3 edge = mix(vec3(1.0, 0.6, 0.1), rainbow(at.y * 0.012 - t * 1.6), rage);
  edge = mix(edge, vec3(1.0), flare);
  float cover = max(fire * 0.96, min(1.0, rim)) * (1.0 - base.a) * uReach.z;
  // On a rampage the pony itself runs hot, light crawling up its hide.
  float band = 0.5 + 0.5 * sin(at.y * 0.07 - t * 11.0);
  // Keep outlines legible through the flash. Scale luma thresholds and
  // headroom by coverage so thin mane strands stay premultiplied.
  float luma = dot(base.rgb, vec3(0.25, 0.625, 0.125));
  float paint = smoothstep(0.04 * base.a, 0.54 * base.a + 0.0001, luma);
  vec3 heat = vec3(0.49, 0.27, 0.05) * rage * band;
  vec3 light = mix(heat, vec3(0.74), flare) * mix(0.08, 1.0, paint);
  vec3 skin = base.rgb + (vec3(base.a) - base.rgb) * light;
  finalColor = vec4(skin + mix(edge, flame, fire) * cover, base.a + cover);
}
`;

/**
 * The fire, full at every tier and essential: it is how the player sees
 * banked rage and a rampage. uAura holds the time, heat, rage and flare;
 * uReach the flames' and the rim's reach in px and the cover.
 */
const AURA = definePass({
  id: 'fury-aura',
  essential: true,
  precision: 'highp',
  glsl: FRAGMENT,
  uniforms: {
    uAura: { value: new Float32Array(4), type: 'vec4<f32>' },
    uReach: { value: new Float32Array(4), type: 'vec4<f32>' },
  },
  mode: () => 'full',
});

/**
 * Fire that grows out of whatever it is applied to: embers while rage builds,
 * a white flash for a trick and rainbow plasma for the length of a rampage.
 */
export class Aura {
  readonly filter: Filter;
  private readonly state: Float32Array;
  private readonly reach: Float32Array;
  /** False while there is nothing to draw, so the pass can be skipped. */
  live = false;

  /**
   * The fire on `host`'s level scope; without a host (the pose trace) on a
   * use of its own that `scope` frees.
   */
  constructor(host: Pick<RenderHost, 'passes' | 'scope'> | null, scope: Scope) {
    const pass =
      host === null
        ? scope.own(unownedPass(AURA))
        : host.passes.use(AURA, host.scope('level'));
    this.filter = pass.filter;
    this.state = pass.uniforms.uAura;
    this.reach = pass.uniforms.uReach;
  }

  /**
   * Sets the fire for this frame. `heat`, `rage` and `flare` run 0..1 and
   * `zoom` is screen pixels per world unit.
   */
  update(
    time: number,
    heat: number,
    rage: number,
    flare: number,
    zoom: number,
  ) {
    const flash = Math.min(1, flare);
    const presence = Math.max(heat, rage, flash);
    this.live = presence > 0.03;
    const flames = zoom * (14 + 56 * heat + 44 * rage + 50 * flash);
    const rim = zoom * (2 + 3 * heat + 3 * rage + 7 * flash);
    this.state.set([time % 600, heat, rage, flare]);
    this.reach.set([flames, rim, Math.min(1, presence * 5), 0]);
    this.filter.padding = flames + 14;
  }
}
