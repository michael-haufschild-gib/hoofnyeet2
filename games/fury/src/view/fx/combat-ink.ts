import { ArenaQuad, centredEffect } from './quad';
import type { Layout } from '../stage';

const RING_END = 0.4;
const LANE_FADE = 0.18;
const RIM_TOP = 0.33;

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
    if (shock.w <= 0.0 || shock.z >= ${RING_END}) return vec2(0.0);
    vec2 d = (at - shock.xy) * vec2(uLane.w, 1.0);
    float crest = length(d) - shock.z;
    float strength = min(1.0, shock.w) * (1.0 - smoothstep(0.12, ${RING_END}, shock.z));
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
    float lane = smoothstep(uLane.x - ${LANE_FADE}, uLane.x, at.y)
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
    red = smoothstep(${RIM_TOP}, 0.55, vUV.y)
      * min(0.9, red + hurt * 0.54 * smoothstep(0.55, 1.0, side));
    float burn = (0.17 * heat + 0.12 * fury) * smoothstep(0.24,0.6,edge);
    float gold = min(0.82, burn + 0.46 * strokes.y) * lane;
    vec4 base = vec4(0.68, 0.0, 0.04, 1.0) * red;
    base = mix(base, vec4(1.0, 0.27, 0.03, 1.0), gold);
    finalColor = mix(base, vec4(1.0, 0.95, 0.76, 1.0), white) * vColor;
  }
`;

const vec = (value: Float32Array) => ({ value, type: 'vec4<f32>' as const });

function advanceRing(slot: Float32Array, dt: number) {
  const strength = slot[3] ?? 0;
  if (strength <= 0) return 0;
  slot[2] = (slot[2] ?? 0) + dt * 1.5;
  slot[3] = Math.max(0, strength - dt * 1.7);
  return slot[3];
}

function visibleRing(slot: Float32Array) {
  return (slot[3] ?? 0) > 0 && (slot[2] ?? 0) < RING_END;
}

function carryRing(
  slot: Float32Array,
  across: number,
  down: number,
  shift: number,
) {
  if (!visibleRing(slot)) return;
  slot[0] = 0.5 + across * ((slot[0] ?? 0.5) - 0.5);
  slot[1] = shift + down * (slot[1] ?? 0);
}

/** A moving panel of impact ink. It sits below scores and above the track. */
export class CombatInk extends ArenaQuad {
  private readonly mood = new Float32Array(4);
  private readonly frame = new Float32Array(4);
  private readonly lane = new Float32Array(4);
  private readonly left = new Float32Array(4);
  private readonly right = new Float32Array(4);
  readonly view = centredEffect('combat-ink', FRAGMENT, {
    ink: {
      uLeft: vec(this.left),
      uRight: vec(this.right),
      uMood: vec(this.mood),
      uFrame: vec(this.frame),
      uLane: vec(this.lane),
    },
  });
  private next = this.left;
  private camera?: Layout;
  private floor = 0;
  private zoom = 0;

  /** Reproject the hit ink independently of the fixed injury rim. */
  rehang(layout: Layout) {
    const { roof, ground, zoom, width, height } = layout;
    if (this.camera === layout && this.floor === roof) return;
    const old = this.camera ?? layout;
    const scale = zoom / (this.zoom || zoom);
    const facing = roof ? -scale : scale;
    const y = this.floor ? -facing : facing;
    const dx = (scale * old.width) / width;
    const dy = (y * old.height) / height;
    const shift = ((roof || ground) - (this.floor || old.ground) * y) / height;
    carryRing(this.left, dx, dy, shift);
    carryRing(this.right, dx, dy, shift);
    this.camera = layout;
    this.floor = roof;
    this.zoom = zoom;
  }

  /** Starts a ring at a point given 0..1 across the screen. */
  shock(x: number, y: number, strength: number) {
    const slot = this.next;
    this.next = slot === this.left ? this.right : this.left;
    slot[0] = x;
    slot[1] = y;
    slot[2] = 0;
    slot[3] = strength;
  }

  /** Marks an actual hit red, independently of the standing vignette. */
  wound() {
    this.mood[1] = 1;
  }

  /** The fight layer can spend an entire demolition hidden with the last travel frame held. */
  clearInjury() {
    this.mood[1] = 0;
    this.mood[2] = 0;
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

  private fit(layout: Layout) {
    this.cover(layout.width, layout.play);
    this.lane[3] = layout.width / layout.height;
    const { roof, ground, lane, zoom, height } = layout;
    const topEdge = roof ? roof - 26 * zoom : lane;
    this.lane[0] = topEdge / height;
    this.lane[1] = (roof ? roof + ground - lane : ground + 26 * zoom) / height;
    this.lane[2] = layout.play / layout.height;

    // Both ramps are zero above this line. Trim the quad and its UVs together
    // so a ring still originates at the screen position of the hit.
    const clear = Math.min(
      RIM_TOP * layout.play,
      topEdge - LANE_FADE * layout.height,
    );
    const top = Math.fround(
      Math.max(0, Math.floor(clear)) / Math.max(1, layout.play),
    );
    const geometry = this.view.geometry;
    if (geometry.uvs[1] === top) return;
    geometry.positions[1] = geometry.positions[3] = top - 0.5;
    geometry.uvs[1] = geometry.uvs[3] = top;
    geometry.getBuffer('aPosition').update();
    geometry.getBuffer('aUV').update();
  }

  /** A healthy, idle fighter draws directly into the scene, without a filter target. */
  update(dt: number, layout: Layout, fury: boolean, danger: number) {
    const shock = Math.max(
      advanceRing(this.left, dt),
      advanceRing(this.right, dt),
    );
    this.frame[0] = Math.max(0, (this.frame[0] ?? 0) - dt * 3.5);
    this.frame[1] = Math.max(0, (this.frame[1] ?? 0) - dt);
    this.frame[2] = Math.max(0, (this.frame[2] ?? 0) - dt * 0.5);
    const heat = this.mood[0] ?? 0;
    const rim = this.mood[2] ?? 0;
    this.mood[0] = heat + ((fury ? 1 : 0) - heat) * Math.min(1, dt * 6);
    this.mood[1] = Math.max(0, (this.mood[1] ?? 0) - dt * 3);
    this.mood[2] = rim + (danger - rim) * Math.min(1, dt * 3);
    this.mood[3] = Math.max(0, (this.mood[3] ?? 0) - dt * 1.4);
    const wash = Math.max(
      this.frame[0],
      this.frame[1],
      this.frame[2],
      this.mood[0],
      this.mood[1],
      this.mood[2],
      this.mood[3],
    );
    // A spent ring can still hold the panel open for the last sliver of
    // impact time. The brush turns on below the panel's usual threshold.
    this.view.visible =
      Math.max(shock, wash) > 0.001 &&
      (wash > 0 || visibleRing(this.left) || visibleRing(this.right));
    this.fit(layout);
  }
}
