import { ArenaQuad, centredEffect } from '../fx/quad';
import { Wiper } from '../gear/wiper';
import type { Layout } from '../stage';
import { uniformVec4 } from './uniforms';

/** Splats that can be on the glass at once. */
const SLOTS = 4;
/** Seconds a splat stays before it has run off. */
const LIFE = 2.2;

// The shader rejects everything beyond the farthest fleck and drip tip.
const FLECK = 1.9;
const DRIP = 2.6;
const PAD = 0.01;

const FRAGMENT = `#version 300 es
  in vec2 vUV;
  out vec4 finalColor;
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
    float pad = ${PAD} * max(1.0, max(abs(s.x), abs(s.y)));
    float edge = ${FLECK} * s.z + pad;
    if (abs(d.x) > edge || d.y < -edge || d.y > ${DRIP} * s.z + pad) return 0.0;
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
    vec2 p = vec2(vUV.x * uFrame.x, vUV.y);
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

/** Gore on the camera, with the wipers immediately above the glass on every tier. */
export class Lens extends ArenaQuad {
  readonly view: ReturnType<typeof centredEffect>;
  readonly wiper = new Wiper();
  private readonly splats: readonly Float32Array[];
  private readonly colors: readonly Float32Array[];
  private readonly frame: Float32Array;
  private next = 0;

  constructor() {
    super();
    const u = {
      uS0: uniformVec4(0, 0, 0, 99),
      uS1: uniformVec4(0, 0, 0, 99),
      uS2: uniformVec4(0, 0, 0, 99),
      uS3: uniformVec4(0, 0, 0, 99),
      uC0: uniformVec4(0.8, 0.1, 0.15, 1),
      uC1: uniformVec4(0.8, 0.1, 0.15, 1),
      uC2: uniformVec4(0.8, 0.1, 0.15, 1),
      uC3: uniformVec4(0.8, 0.1, 0.15, 1),
      uFrame: uniformVec4(1),
    };
    this.view = centredEffect('fury-lens', FRAGMENT, { glass: u }, 'mediump');
    this.splats = [u.uS0.value, u.uS1.value, u.uS2.value, u.uS3.value];
    this.colors = [u.uC0.value, u.uC1.value, u.uC2.value, u.uC3.value];
    this.frame = u.uFrame.value;
    this.view.visible = false;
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
    this.view.visible = true;
  }

  /**
   * Ages every splat and resizes the overlay to the screen. `play` is the
   * height of the playfield, which is the part the wiper sweeps.
   */
  update(
    dt: number,
    layout: Layout,
    fighting: boolean,
    screen: Pick<Layout, 'width' | 'height'>,
  ) {
    const { width, height, play } = layout;
    this.wiper.update(dt, fighting ? this.mess() : null, width, play);
    this.frame[0] = width / Math.max(1, height);
    if (!this.view.visible) return;
    // Align UVs with device pixels even when a tier change rounds the back buffer.
    this.cover(screen.width, screen.height);
    let live = false;
    for (const slot of this.splats) {
      slot[3] = (slot[3] ?? 99) + dt;
      if ((slot[3] ?? 99) < LIFE) live = true;
      else slot[2] = 0;
    }
    this.view.visible = live;
    if (live) this.fitGlass(this.frame[0] ?? 1);
  }

  // Keep one blend for overlapping colours. Use the original screen UVs even
  // after rotation, when a wet patch may lie entirely outside the glass.
  private fitGlass(aspect: number) {
    if (!(aspect > 0)) return;
    let left = aspect,
      right = 0,
      top = 1,
      bottom = 0;
    for (const slot of this.splats) {
      const size = slot[2] ?? 0;
      if (size <= 0) continue;
      const x = slot[0] ?? 0,
        y = slot[1] ?? 0;
      // Leave headroom for rounding the fragment's mediump coordinates.
      const pad = (PAD + 0.005) * Math.max(1, Math.abs(x), Math.abs(y));
      const edge = FLECK * size + pad;
      left = Math.min(left, x - edge);
      right = Math.max(right, x + edge);
      top = Math.min(top, y - edge);
      bottom = Math.max(bottom, y + DRIP * size + pad);
    }
    this.crop(
      Math.fround(Math.max(0, left / aspect)),
      Math.fround(Math.max(0, top)),
      Math.fround(Math.min(1, right / aspect)),
      Math.fround(Math.min(1, bottom)),
    );
  }

  private crop(left: number, top: number, right: number, bottom: number) {
    const geometry = this.view.geometry;
    const { uvs, positions } = geometry;
    if (
      uvs[0] === left &&
      uvs[1] === top &&
      uvs[2] === right &&
      uvs[5] === bottom
    )
      return;
    uvs[0] = uvs[6] = left;
    uvs[1] = uvs[3] = top;
    uvs[2] = uvs[4] = right;
    uvs[5] = uvs[7] = bottom;
    for (let i = 0; i < 8; i++) positions[i] = (uvs[i] ?? 0) - 0.5;
    geometry.getBuffer('aPosition').update();
    geometry.getBuffer('aUV').update();
  }

  /** Cleans the glass at once. */
  clear() {
    for (const slot of this.splats) slot.set([0, 0, 0, 99]);
    this.view.visible = false;
  }
}
