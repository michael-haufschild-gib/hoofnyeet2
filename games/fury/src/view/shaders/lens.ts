import { Container, Sprite, Texture } from 'pixi.js';
import {
  definePass,
  type RenderHost,
} from '../../../../../packages/render/src/index';
import { uniformVec4 } from './uniforms';
import { Wiper } from '../gear/wiper';
import type { Layout } from '../stage';

/** Splats that can be on the glass at once. */
const SLOTS = 4;
/** Seconds a splat stays before it has run off. */
const LIFE = 2.2;

const FRAGMENT = `
  uniform vec4 uS0;
  uniform vec4 uS1;
  uniform vec4 uS2;
  uniform vec4 uS3;
  uniform vec4 uC0;
  uniform vec4 uC1;
  uniform vec4 uC2;
  uniform vec4 uC3;
  uniform vec4 uFrame;

  float hash(float n) {
    return fract(sin(n * 12.9898) * 43758.5453);
  }

  // Coverage of one splat: a lumpy blob that slumps into drips.
  float splat(vec2 p, vec4 s, float seed) {
    if (s.z <= 0.0) return 0.0;
    vec2 d = p - s.xy;
    // Flecks reach 1.7 + 0.15 radii. Drip tips reach 2.4 + 1.3 * 0.12 below.
    // Leave room for mediump rounding when adding offsets to the centre.
    float pad = 0.01 * max(1.0, max(abs(s.x), abs(s.y)));
    float edge = 1.9 * s.z + pad;
    if (abs(d.x) > edge || d.y < -edge || d.y > 2.6 * s.z + pad) return 0.0;
    float angle = atan(d.y, d.x);
    float lumps = 0.8 + 0.13 * sin(angle * 3.0 + seed)
      + 0.09 * sin(angle * 7.0 + seed * 2.3)
      + 0.05 * sin(angle * 13.0 + seed * 5.1);
    float radius = s.z * lumps * min(1.0, 0.3 + s.w * 12.0);
    float cover = smoothstep(radius, radius * 0.8, length(d));
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      float cx = s.x + (hash(seed + fi) - 0.5) * s.z * 1.5;
      float width = s.z * (0.05 + 0.07 * hash(seed + fi + 9.0));
      float reach = s.z * (0.5 + 1.9 * hash(seed + fi + 4.0));
      float run = reach * smoothstep(0.05, 1.9, s.w);
      float across = smoothstep(width, width * 0.55, abs(p.x - cx));
      float along = step(s.y, p.y) * step(p.y, s.y + run);
      float tip = smoothstep(width * 1.3, width * 0.85, length(p - vec2(cx, s.y + run)));
      cover = max(cover, max(across * along, tip));
    }
    // Flecks thrown clear of the main blob.
    for (int i = 0; i < 6; i++) {
      float fi = float(i) + 20.0;
      vec2 at = s.xy + (vec2(hash(seed + fi), hash(seed + fi + 3.0)) - 0.5) * s.z * 3.4;
      float size = s.z * (0.05 + 0.1 * hash(seed + fi + 7.0));
      cover = max(cover, smoothstep(size, size * 0.6, length(p - at)));
    }
    float fade = 1.0 - smoothstep(${(LIFE * 0.62).toFixed(2)}, ${LIFE.toFixed(2)}, s.w);
    return cover * fade;
  }

  void main() {
    vec2 p = vec2(vUnit.x * uFrame.x, vUnit.y);
    float a0 = splat(p, uS0, 1.7);
    float a1 = splat(p, uS1, 4.1);
    float a2 = splat(p, uS2, 7.9);
    float a3 = splat(p, uS3, 11.3);
    float total = max(max(a0, a1), max(a2, a3));
    if (total <= 0.001) {
      finalColor = vec4(0.0);
      return;
    }
    vec3 color = (uC0.rgb * a0 + uC1.rgb * a1 + uC2.rgb * a2 + uC3.rgb * a3)
      / max(0.001, a0 + a1 + a2 + a3);
    // A wet highlight near each edge keeps it reading as liquid on glass.
    float rim = smoothstep(0.2, 0.95, total) * (1.0 - smoothstep(0.95, 1.0, total));
    color = color * (0.72 + 0.28 * total) + vec3(0.25) * rim;
    float alpha = total * 0.82;
    finalColor = vec4(color * alpha, alpha);
  }
`;

/** The splats on the glass, at every tier: they are the gore a hit throws at the player. */
const LENS = definePass({
  id: 'fury-lens',
  essential: false,
  glsl: FRAGMENT,
  uniforms: {
    uS0: uniformVec4(0, 0, 0, 99),
    uS1: uniformVec4(0, 0, 0, 99),
    uS2: uniformVec4(0, 0, 0, 99),
    uS3: uniformVec4(0, 0, 0, 99),
    uC0: uniformVec4(0.8, 0.1, 0.15, 1),
    uC1: uniformVec4(0.8, 0.1, 0.15, 1),
    uC2: uniformVec4(0.8, 0.1, 0.15, 1),
    uC3: uniformVec4(0.8, 0.1, 0.15, 1),
    uFrame: uniformVec4(1),
  },
  mode: () => 'full',
});

/**
 * Gore on the camera: procedural splats that hit the glass and run down it,
 * and the wiper that deals with them. The splats are drawn by a shader over a
 * full-screen sprite, so they cost one pass.
 */
export class Lens {
  readonly view = new Container();
  readonly wiper = new Wiper();
  private readonly glass = new Sprite(Texture.WHITE);
  private readonly splats: readonly Float32Array[];
  private readonly colors: readonly Float32Array[];
  private readonly frame: Float32Array;
  private next = 0;

  /** The glass on `host`'s level scope. */
  constructor(host: Pick<RenderHost, 'passes' | 'scope' | 'renderer'>) {
    const pass = host.passes.use(LENS, host.scope('level'));
    void pass.prepare?.(host.renderer);
    const u = pass.uniforms;
    this.splats = [u.uS0, u.uS1, u.uS2, u.uS3];
    this.colors = [u.uC0, u.uC1, u.uC2, u.uC3];
    this.frame = u.uFrame;
    this.glass.filters = [pass.filter];
    this.glass.alpha = 0.999;
    this.glass.visible = false;
    this.view.addChild(this.glass, this.wiper.view);
    this.wiper.onClear = () => {
      this.smear();
    };
  }

  /** Splats still wet enough to be worth wiping. */
  private mess() {
    let n = 0;
    for (const slot of this.splats) if ((slot[3] ?? 99) < LIFE * 0.5) n++;
    return n;
  }

  /** Hurries every splat off the glass, as a wiper blade would. */
  private smear() {
    for (const slot of this.splats)
      slot[3] = Math.max(slot[3] ?? 99, LIFE * 0.86);
  }

  /**
   * Throws a splat at the glass. `x` and `y` run 0..1 across the screen and
   * `size` is its radius as a share of the screen's height.
   */
  splat(x: number, y: number, size: number, color: number) {
    const slot = this.splats[this.next];
    const tint = this.colors[this.next];
    this.next = (this.next + 1) % SLOTS;
    if (!slot || !tint) return;
    slot[0] = x * (this.frame[0] ?? 1);
    slot[1] = y;
    slot[2] = size;
    slot[3] = 0;
    tint[0] = ((color >> 16) & 255) / 255;
    tint[1] = ((color >> 8) & 255) / 255;
    tint[2] = (color & 255) / 255;
    this.glass.visible = true;
  }

  /**
   * Ages every splat and resizes the overlay to the screen. `play` is the
   * height of the playfield, which is the part the wiper sweeps.
   */
  update(dt: number, layout: Layout, fighting: boolean) {
    const { width, height, play } = layout;
    this.wiper.update(dt, fighting ? this.mess() : null, width, play);
    this.frame[0] = width / Math.max(1, height);
    if (!this.glass.visible) return;
    this.glass.setSize(width, height);
    let live = false;
    for (const slot of this.splats) {
      slot[3] = (slot[3] ?? 99) + dt;
      if ((slot[3] ?? 99) < LIFE) live = true;
      else slot[2] = 0;
    }
    this.glass.visible = live;
  }

  /** Cleans the glass at once. */
  clear() {
    for (const slot of this.splats) slot.set([0, 0, 0, 99]);
    this.glass.visible = false;
  }
}
