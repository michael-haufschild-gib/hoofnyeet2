import { Container, Filter, Sprite, Texture } from 'pixi.js';
import { Wiper } from '../gear/wiper';
import { SCREEN_VERTEX } from './vertex';

/** Splats that can be on the glass at once. */
const SLOTS = 4;
/** Seconds a splat stays before it has run off. */
const LIFE = 2.2;

const FRAGMENT = `
  in vec2 vUnit;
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

  // What has run down from the top edge of the glass by now: a ragged hem of
  // blood with a few long drips, as deep as the level has been messy.
  float hem(vec2 p, float level) {
    if (level <= 0.0) return 0.0;
    float x = p.x * 7.0;
    float ragged = 0.5 + 0.5 * sin(x * 1.3 + 1.7) * sin(x * 0.47 + 0.3);
    float column = floor(x * 2.0);
    float drip = pow(hash(column + 3.0), 4.0);
    float across = smoothstep(0.34, 0.12, abs(fract(x * 2.0) - 0.5));
    float depth = level * (0.008 + 0.026 * ragged + 0.1 * drip * across);
    return smoothstep(depth, depth * 0.8, p.y);
  }

  void main() {
    vec2 p = vec2(vUnit.x * uFrame.x, vUnit.y);
    float a0 = splat(p, uS0, 1.7);
    float a1 = splat(p, uS1, 4.1);
    float a2 = splat(p, uS2, 7.9);
    float a3 = splat(p, uS3, 11.3);
    float top = hem(p, uFrame.y);
    float total = max(max(max(a0, a1), max(a2, a3)), top);
    if (total <= 0.001) {
      finalColor = vec4(0.0);
      return;
    }
    vec3 color = (uC0.rgb * a0 + uC1.rgb * a1 + uC2.rgb * a2 + uC3.rgb * a3
      + vec3(0.62, 0.05, 0.09) * top)
      / max(0.001, a0 + a1 + a2 + a3 + top);
    // A wet highlight near each edge keeps it reading as liquid on glass.
    float rim = smoothstep(0.2, 0.95, total) * (1.0 - smoothstep(0.95, 1.0, total));
    color = color * (0.72 + 0.28 * total) + vec3(0.25) * rim;
    float alpha = total * 0.82;
    finalColor = vec4(color * alpha, alpha);
  }
`;

function rgb(color: number) {
  return [
    ((color >> 16) & 255) / 255,
    ((color >> 8) & 255) / 255,
    (color & 255) / 255,
  ] as const;
}

/**
 * Gore on the camera: procedural splats that hit the glass and run down it,
 * and the wiper that deals with them. The splats are drawn by a shader over a
 * full-screen sprite, so they cost one pass.
 */
export class Lens {
  readonly view = new Container();
  readonly wiper = new Wiper();
  private readonly glass = new Sprite(Texture.WHITE);
  private readonly splats: Float32Array[] = [];
  private readonly colors: Float32Array[] = [];
  private readonly frame = new Float32Array([1, 0, 0, 0]);
  private next = 0;
  /** 0..1: how far the blood has run down from the top of the glass. */
  soak = 0;

  constructor() {
    for (let i = 0; i < SLOTS; i += 1) {
      this.splats.push(new Float32Array([0, 0, 0, 99]));
      this.colors.push(new Float32Array([0.8, 0.1, 0.15, 1]));
    }
    const vec4 = (value: Float32Array | undefined) => ({
      value: value ?? new Float32Array(4),
      type: 'vec4<f32>' as const,
    });
    this.glass.filters = [
      Filter.from({
        gl: { vertex: SCREEN_VERTEX, fragment: FRAGMENT },
        resources: {
          lens: {
            uS0: vec4(this.splats[0]),
            uS1: vec4(this.splats[1]),
            uS2: vec4(this.splats[2]),
            uS3: vec4(this.splats[3]),
            uC0: vec4(this.colors[0]),
            uC1: vec4(this.colors[1]),
            uC2: vec4(this.colors[2]),
            uC3: vec4(this.colors[3]),
            uFrame: vec4(this.frame),
          },
        },
      }),
    ];
    this.glass.alpha = 0.999;
    this.glass.visible = false;
    this.view.addChild(this.glass, this.wiper.view);
    this.wiper.onClear = () => {
      this.smear();
    };
  }

  /** Splats still wet enough to be worth wiping. */
  private mess() {
    return this.splats.filter((slot) => (slot[3] ?? 99) < LIFE * 0.5).length;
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
    slot.set([x * (this.frame[0] ?? 1), y, size, 0]);
    tint.set([...rgb(color), 1]);
    this.glass.visible = true;
  }

  /**
   * Ages every splat and resizes the overlay to the screen. `play` is the
   * height of the playfield, which is the part the wiper sweeps.
   */
  update(dt: number, width: number, height: number, play: number) {
    this.frame[0] = width / Math.max(1, height);
    this.glass.width = width;
    this.glass.height = height;
    this.wiper.update(dt, this.mess(), width, play);
    const hem = this.frame[1] ?? 0;
    this.frame[1] = hem + (this.soak - hem) * Math.min(1, dt * 1.2);
    let live = hem > 0.004 || this.soak > 0;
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
