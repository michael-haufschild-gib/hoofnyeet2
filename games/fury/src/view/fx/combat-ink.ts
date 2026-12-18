import { Mesh, Shader, type Renderer } from 'pixi.js';
import {
  type GpuOwner,
  MESH_VERTEX,
  unitQuad,
  warmMesh,
} from '../../../../../packages/render/src/index';
import type { Layout } from '../stage';

/**
 * Draw directly over the fight. The red rim is the one health indicator.
 * There is no scene texture and no clock here. Nothing moves a painted
 * pixel or darkens the sky on later laps.
 */
const FRAGMENT = `
  in vec2 vUV;
  in vec4 vColor;
  out vec4 finalColor;
  uniform vec4 uLeft;
  uniform vec4 uRight;
  uniform vec4 uMood;
  uniform vec4 uFrame;
  uniform vec4 uLane;

  // A double stroke of cream and vermilion expanding out of the contact.
  vec2 ring(vec4 shock, vec2 at) {
    if (shock.w <= 0.0) return vec2(0.0);
    vec2 d = (at - shock.xy) * vec2(uLane.w, 1.0);
    float crest = length(d) - shock.z;
    float strength = min(1.0, shock.w) * (1.0 - smoothstep(0.12, 0.4, shock.z));
    return (vec2(1.0) - smoothstep(vec2(0.0), vec2(0.007, 0.012),
            abs(crest + vec2(0.0, 0.012)))) * strength;
  }

  // Tapered brush strokes point inwards from the sides of the lane.
  float rush(vec2 at, float power) {
    if (power <= 0.0) return 0.0;
    float reach = abs(at.x) * 2.0;
    float band = at.y / max(0.24, reach) * 33.0;
    float seed = fract(floor(band) * 0.618 + step(0.0,at.x) * 0.21);
    float width = max(0.0, reach - 1.0 + power * (0.12 + seed * 0.42));
    float centre = 0.25 + 0.45 * seed;
    return smoothstep(0.0, 0.04, width * 0.46 - abs(fract(band) - centre));
  }

  void main() {
    vec2 at = vUV * vec2(1.0, uLane.z);
    float lane = smoothstep(uLane.x - 0.18, uLane.x, at.y)
      * (1.0 - smoothstep(uLane.y, max(uLane.z, uLane.y + 0.001), at.y));
    float fury = uMood.x;
    float hurt = uMood.y;
    float danger = uMood.z;
    float heat = uMood.w;
    float impact = step(0.00001, uFrame.y);
    float push = min(1.0, impact + uFrame.z * 14.0 + uFrame.x * 0.4);
    vec2 strokes = ring(uLeft, at) + ring(uRight, at);
    float brush = rush(at - vec2(0.5, (uLane.x + uLane.y) * 0.5), push);
    float white = min(0.93, 0.78 * brush + 0.9 * strokes.x + 0.12 * uFrame.x) * lane;
    float edge = length((vUV - 0.5) * vec2(1.0, 1.08)) * 1.35;
    // The warning grows in from the sides, leaving the sky and centre clear.
    float side = abs(vUV.x - 0.5) * 2.0;
    float rim = smoothstep(mix(0.89, 0.65, danger), 1.0, side);
    float red = danger * rim * (0.88 - 0.34 * lane);
    red = smoothstep(0.33, 0.55, vUV.y)
      * min(0.9, red + hurt * 0.54 * smoothstep(0.55, 1.0, side));
    float burn = (0.17 * heat + 0.12 * fury) * smoothstep(0.24,0.6,edge);
    float gold = min(0.82, burn + 0.46 * strokes.y) * lane;
    vec4 base = vec4(0.68, 0.0, 0.04, 1.0) * red;
    base = mix(base, vec4(1.0, 0.27, 0.03, 1.0), gold);
    finalColor = mix(base, vec4(1.0, 0.95, 0.76, 1.0), white) * vColor;
  }
`;

const vec = (value: Float32Array) => ({ value, type: 'vec4<f32>' as const });

/** A moving panel of impact ink. It sits below scores and above the track. */
export class CombatInk implements GpuOwner {
  readonly label = 'combat-ink';
  private readonly mood = new Float32Array(4);
  private readonly frame = new Float32Array(4);
  private readonly lane = new Float32Array(4);
  private readonly left = new Float32Array(4);
  private readonly right = new Float32Array(4);
  private readonly geometry = unitQuad(0, 0);
  private readonly shader = Shader.from({
    gl: {
      vertex: MESH_VERTEX,
      fragment: FRAGMENT,
      preferredFragmentPrecision: 'highp',
    },
    resources: {
      ink: {
        uLeft: vec(this.left),
        uRight: vec(this.right),
        uMood: vec(this.mood),
        uFrame: vec(this.frame),
        uLane: vec(this.lane),
      },
    },
  });
  readonly view = new Mesh({
    geometry: this.geometry,
    shader: this.shader,
    label: this.label,
  });
  private readonly shocks = [this.left, this.right];
  private next = 0;

  bytes() {
    return (
      4 * 4 * Float32Array.BYTES_PER_ELEMENT + 6 * Uint16Array.BYTES_PER_ELEMENT
    );
  }

  prepare(renderer: Renderer) {
    warmMesh(renderer, this.view);
  }

  restore(renderer: Renderer) {
    this.prepare(renderer);
  }

  dispose() {
    this.view.destroy();
    this.shader.destroy();
    this.geometry.destroy(true);
  }

  /** Starts a ring at a point given 0..1 across the screen. */
  shock(x: number, y: number, strength: number) {
    const slot = this.shocks[this.next];
    this.next = (this.next + 1) % this.shocks.length;
    slot?.set([x, y, 0, strength]);
  }

  /** Marks an actual hit red, independently of the standing vignette. */
  wound() {
    this.mood[1] = 1;
  }

  /** Washes the lane in gold at the point of impact. */
  flash(amount: number) {
    this.frame[0] = Math.max(this.frame[0] ?? 0, amount);
  }

  /** Sends speed lines towards the horse. */
  lunge(amount: number) {
    this.frame[2] = Math.max(this.frame[2] ?? 0, amount);
  }

  /** Pins a burst of converging strokes to the impact. */
  impact(seconds: number) {
    this.frame[1] = Math.max(this.frame[1] ?? 0, seconds);
  }

  /** Bakes the lane orange while something burns; fades on its own. */
  heat(amount: number) {
    this.mood[3] = Math.max(this.mood[3] ?? 0, amount);
  }

  private advance(dt: number) {
    let strongest = 0;
    for (const shock of this.shocks) {
      shock[2] = (shock[2] ?? 0) + dt * 1.5;
      shock[3] = Math.max(0, (shock[3] ?? 0) - dt * 1.7);
      strongest = Math.max(strongest, shock[3]);
    }
    this.frame[0] = Math.max(0, (this.frame[0] ?? 0) - dt * 3.5);
    this.frame[1] = Math.max(0, (this.frame[1] ?? 0) - dt);
    this.frame[2] = Math.max(0, (this.frame[2] ?? 0) - dt * 0.5);
    return Math.max(strongest, this.frame[0], this.frame[1], this.frame[2]);
  }

  /** A healthy, idle fighter draws directly into the scene, without a filter target. */
  update(dt: number, layout: Layout, fury: boolean, danger: number) {
    const strike = this.advance(dt);
    const heat = this.mood[0] ?? 0;
    const rim = this.mood[2] ?? 0;
    this.mood[0] = heat + ((fury ? 1 : 0) - heat) * Math.min(1, dt * 6);
    this.mood[1] = Math.max(0, (this.mood[1] ?? 0) - dt * 3);
    this.mood[2] = rim + (danger - rim) * Math.min(1, dt * 3);
    this.mood[3] = Math.max(0, (this.mood[3] ?? 0) - dt * 1.4);
    this.view.visible =
      Math.max(strike, this.mood[0], this.mood[1], this.mood[2], this.mood[3]) >
      0.001;
    this.view.scale.set(layout.width, layout.play);
    this.lane[3] = layout.width / layout.height;
    this.lane[0] = layout.lane / layout.height;
    this.lane[1] = (layout.ground + 26 * layout.zoom) / layout.height;
    this.lane[2] = layout.play / layout.height;
  }
}
