import { Container, Matrix, type Bounds, type Filter } from 'pixi.js';
import type { Scope } from '../../../../../packages/core/src/index';
import {
  definePass,
  type RenderHost,
  unownedPass,
} from '../../../../../packages/render/src/index';
import { uniformVec4 } from './uniforms';

/**
 * The fire's fragment. `at` is the output pixel and `px` one input texel in
 * texture coordinates, both from the kit's vSize, which keeps uInputSize in
 * the vertex stage alone.
 */
const FRAGMENT = `uniform vec4 uInputClamp;
uniform vec4 uInputPixel;
uniform vec4 uAura;
uniform vec4 uReach;
uniform vec4 uVault;
uniform vec4 uSight;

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
  // Neighbours can leave the search at different steps. The filter has one mip level.
  return textureLod(uTexture, clamp(uv, uInputClamp.xy, uInputClamp.zw), 0.0).a;
}

vec3 rainbow(float hue) {
  return 0.55 + 0.45 * cos(6.2832 * (hue + vec3(0.0, 0.33, 0.67)));
}

// The opaque disc passes ahead of the plumes, behind Buttercup's eye.
// Pixi snaps the clipped filter origin down to the preceding physical pixel.
float foreground(vec2 at) {
  if (uVault.z == 0.0) return 1.0;
  float density = uInputPixel.x * vSize.z;
  vec2 p = at - fract(uSight.zw * density) / density;
  float disc = length(p - uVault.xy);
  float cheek = length(p - uSight.xy);
  return max(smoothstep(uVault.z - 1.0, uVault.z, disc),
             1.0 - smoothstep(uVault.w, uVault.w + 1.0, cheek));
}

vec4 paint(vec2 at) {
  vec2 px = vSize.zw;
  vec4 base = texture(uTexture, vTextureCoord);
  // Keep the painted eyes and the fine ink on the gear at their original values.
  if (base.a >= 0.999) return base;
  float rim = 0.0;
  float bevel = 0.0;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7854;
    vec2 ray = vec2(cos(a), sin(a));
    float hit = body(vTextureCoord + ray * uReach.y * px);
    rim = max(rim, hit);
    bevel = max(bevel, hit * max(0.0, dot(ray, vec2(0.5, 0.866))));
  }
  // A cold enamel edge follows the whole silhouette until ricochets end.
  vec3 enamel = mix(vec3(0.01, 0.53, 0.84), vec3(0.59, 1.0, 1.0), bevel);
  float shield = uReach.w * rim;
  // The shield covers all possible fire only where the sampled rim is solid.
  if (uReach.z == 0.0 || shield == 1.0) {
    return base + vec4(enamel, 1.0) * (shield * (1.0 - base.a));
  }
  float t = uAura.x;
  float rage = uAura.z;
  float flare = min(1.0, uAura.w);
  float reach = uReach.x;
  // The nearest hit sets the height. Even the tallest tongue reaches 0.95,
  // where its coverage is already zero, so only steps 1 through 18 can burn.
  float h = 1.0;
  for (int i = 1; i <= 18; i++) {
    float k = float(i) / 20.0;
    float lean = sin(k * 5.0 + t * 7.0 + at.x * 0.04) * k * reach * 0.12;
    if (body(vTextureCoord + vec2(lean, k * reach) * px) > 0.5) {
      h = k;
      break;
    }
  }
  if (h == 1.0 && rim == 0.0) return base;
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
  rim *= 0.55 + 0.45 * rage + flare;
  vec3 edge = mix(vec3(1.0, 0.6, 0.1), rainbow(at.y * 0.012 - t * 1.6), rage);
  edge = mix(edge, vec3(1.0), flare);
  float cover = max(fire * 0.96, min(1.0, rim)) * uReach.z;
  vec3 edgeColor = mix(edge, flame, fire) * max(0.0, cover - shield) + enamel * shield;
  return base + vec4(edgeColor, max(cover, shield)) * (1.0 - base.a);
}

void main() {
  vec2 at = vUnit * vSize.xy;
  finalColor = paint(at) * foreground(at);
}
`;

/**
 * The fire, full at every tier and essential: it is how the player sees
 * banked rage, a rampage and temporary protection. uAura holds the time,
 * heat, rage and flare. uReach holds flame height, rim width and both coverages.
 */
const AURA = definePass({
  id: 'fury-aura',
  essential: true,
  precision: 'highp',
  glsl: FRAGMENT,
  uniforms: {
    uAura: { value: new Float32Array(4), type: 'vec4<f32>' },
    uReach: { value: new Float32Array(4), type: 'vec4<f32>' },
    uVault: uniformVec4(),
    uSight: uniformVec4(),
  },
  mode: () => 'full',
});

/**
 * Fire that grows out of whatever it is applied to: embers while rage builds,
 * a white flash for a trick and rainbow plasma for the length of a rampage.
 */
export class Aura extends Container {
  private crossing: Container | null = null;
  private eye: Container | null = null;
  private readonly matrix = new Matrix();
  private readonly vault: Float32Array;
  private readonly sight: Float32Array;
  private rise = 0;
  private readonly filter: Filter;
  private readonly state: Float32Array;
  private readonly reach: Float32Array;

  /**
   * The fire on `host`'s level scope; without a host (the pose trace) on a
   * use of its own that `scope` frees.
   */
  constructor(
    host: Pick<RenderHost, 'passes' | 'scope' | 'renderer'> | null,
    scope: Scope,
  ) {
    super({ label: 'pony' });
    const pass =
      host === null
        ? scope.own(unownedPass(AURA))
        : host.passes.use(AURA, host.scope('level'));
    // The pony is built after the host's warm pass. Never link on a kick.
    if (host) void pass.prepare?.(host.renderer);
    this.filter = pass.filter;
    this.state = pass.uniforms.uAura;
    this.reach = pass.uniforms.uReach;
    this.vault = pass.uniforms.uVault;
    this.sight = pass.uniforms.uSight;
  }

  /** Keep the live disc on its original fighting lane throughout the opposite-perch arc. @hot */
  static trackDisc(boss: Container, crossing: boolean) {
    const pony = boss.parent?.getChildByLabel('pony');
    if (pony instanceof Aura)
      pony.crossing = crossing ? boss.getChildByLabel('solar-disc') : null;
  }

  /** Resolve both poses after camera and recoil. Lifting the whole actor covers
   * Buttercup with the much larger corona during a turn on short screens. @hot */
  private overflight(ink: Bounds) {
    const { crossing, vault, sight, matrix } = this;
    vault[2] = 0;
    if (!crossing) return;
    if (!this.parent || crossing.parent?.parent !== this.parent) {
      this.crossing = null;
      return;
    }
    if ((this.state[2] ?? 0) <= 0.03) return;
    this.eye ??= this.getChildByLabel('eye', true);
    if (!this.eye) return;
    const left = Math.max(0, ink.minX);
    const top = Math.max(0, ink.minY);
    const { padding } = this.filter;
    crossing.getGlobalTransform(matrix);
    vault[0] = matrix.tx - left + padding;
    vault[1] = matrix.ty - top + padding;
    // The disc's black mourning band runs at radius 0.478 of the half-quad.
    vault[2] = 0.239 * Math.hypot(matrix.a, matrix.b);
    this.getGlobalTransform(matrix);
    vault[3] = 20 * Math.hypot(matrix.a, matrix.b);
    this.eye.getGlobalTransform(matrix);
    sight[0] = matrix.tx - left + padding;
    sight[1] = matrix.ty - top + padding;
    sight[2] = left;
    sight[3] = top;
  }

  /** Pixi measures the filter in screen space after every socket has moved.
   * Extend that same result upward without walking the whole rig twice. @hot */
  override getFastGlobalBounds(layers?: boolean, bounds?: Bounds) {
    const ink = super.getFastGlobalBounds(layers, bounds);
    // Let a wide buck reuse the taller fire target instead of pooling a second size.
    if (this.rise > 0)
      ink.minY = Math.min(ink.minY - this.rise, ink.maxY - ink.width);
    this.overflight(ink);
    return ink;
  }

  /**
   * Sets the fire for this frame. `mercy` is seconds of protection left,
   * `zoom` is screen pixels per world unit. @hot
   */
  update(
    time: number,
    heat: number,
    rage: number,
    flare: number,
    zoom: number,
    mercy: number,
  ) {
    const flash = Math.min(1, flare);
    const presence = Math.max(heat, rage, flash);
    const fire = presence > 0.03;
    const shield = Math.max(0, Math.min(1, mercy / 0.12));
    const live = fire || shield > 0;
    if (live !== (this.filters?.[0] === this.filter))
      this.filters = live ? this.filter : null;
    const flames = fire ? zoom * (14 + 56 * heat + 44 * rage + 50 * flash) : 0;
    const rim = zoom * (2 + 3 * heat + 3 * rage + 7 * flash);
    this.state[0] = time % 600;
    this.state[1] = heat;
    this.state[2] = rage;
    this.state[3] = flare;
    this.reach[0] = flames;
    this.reach[1] = rim + (Math.max(2.5, zoom * 4.5) - rim) * shield;
    this.reach[2] = fire ? Math.min(1, presence * 5) : 0;
    this.reach[3] = shield;
    // The highest tap rises 18/20 of the reach, leaning by at most 12%.
    // Only the outline needs room below the feet. Keep two texels for sampling.
    const height = flames * 0.9;
    const edge = Math.max(this.reach[1], height * 0.12);
    this.filter.padding = Math.ceil(edge) + 2;
    this.rise = Math.max(0, Math.ceil(height) + 2 - this.filter.padding);
  }
}
