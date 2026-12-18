import type { Filter } from 'pixi.js';
import {
  definePass,
  type RenderHost,
} from '../../../../../packages/render/src/index';

const FRAGMENT = `
  uniform vec4 uShock0;
  uniform vec4 uShock1;
  uniform vec4 uMood;
  uniform vec4 uFrame;
  uniform vec4 uTrip;
  uniform vec4 uLamp;
  uniform vec4 uVision;
  uniform vec4 uLane;

  // Pushes a sample outwards across an expanding ring.
  vec2 ripple(vec2 unit, vec4 shock) {
    if (shock.w <= 0.0) return vec2(0.0);
    vec2 d = (unit - shock.xy) * vec2(uFrame.x, 1.0);
    float dist = length(d);
    float band = 1.0 - smoothstep(0.0, 0.09, abs(dist - shock.z));
    return normalize(d + vec2(0.0001)) * band * shock.w * 0.045 / vec2(uFrame.x, 1.0);
  }

  vec3 grab(vec2 unit) {
    vec2 uv = clamp(unit, vec2(0.001), vec2(0.999)) * vScale;
    return texture(uTexture, uv).rgb;
  }

  vec3 hueShift(vec3 c, float a) {
    const vec3 k = vec3(0.57735);
    float ca = cos(a);
    float sa = sin(a);
    return c * ca + cross(k, c) * sa + k * dot(k, c) * (1.0 - ca);
  }

  float grain(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  // Blood coming down in sheets: thin streaks, two layers deep.
  float downpour(vec2 unit, float time) {
    float total = 0.0;
    for (int i = 0; i < 2; i++) {
      float fi = float(i);
      float cols = 44.0 + fi * 30.0;
      float x = (unit.x * uFrame.x + unit.y * 0.07) * cols;
      float seed = grain(vec2(floor(x), fi * 7.0 + 1.0));
      float fall = fract(unit.y * (0.8 + fi * 0.5) - time * (1.2 + seed + fi * 0.5) + seed * 9.0);
      float streak = smoothstep(0.72, 1.0, fall);
      float across = 1.0 - smoothstep(0.1, 0.45, abs(fract(x) - 0.5));
      total += streak * across * step(0.4, seed) * (0.6 - fi * 0.22);
    }
    return total;
  }

  // Rows of fat pixels in BUDGET CUTS: about three screen pixels to a cell.
  float budgetRows(float power) {
    return mix(900.0, max(120.0, uFrame.w / 3.3), power);
  }

  // Where a vision looks instead: a swim, a roll, a wobble or fat pixels.
  vec2 warp(vec2 unit, int vis, float power, float time) {
    if (vis == 2) {
      unit += vec2(sin(unit.y * 14.0 + time * 2.0), cos(unit.x * 11.0 + time * 1.7))
        * 0.006 * power;
    } else if (vis == 3) {
      float roll = sin(time * 0.7) * 0.025 * power;
      vec2 c = (unit - 0.5) * vec2(uFrame.x, 1.0) * (1.0 - 0.04 * power);
      c = mat2(cos(roll), -sin(roll), sin(roll), cos(roll)) * c;
      unit = c / vec2(uFrame.x, 1.0) + 0.5
        + vec2(sin(time * 0.45) * 0.012, cos(time * 0.6) * 0.008) * power;
    } else if (vis == 4) {
      float line = floor(unit.y * 220.0);
      float tear = smoothstep(0.02, 0.0, abs(fract(unit.y * 0.7 - time * 0.13) - 0.5));
      unit.x += ((grain(vec2(line, floor(time * 24.0))) - 0.5) * 0.004 + tear * 0.018)
        * power;
    } else if (vis == 5) {
      float rows = budgetRows(power);
      vec2 cells = vec2(rows * uFrame.x, rows);
      unit = (floor(unit * cells) + 0.5) / cells;
    }
    return unit;
  }

  // What a vision makes of a colour.
  vec3 tinted(vec3 color, int vis, float power, float time, vec2 unit, vec2 at) {
    float light = dot(color, vec3(0.3, 0.59, 0.11));
    vec3 seen = color;
    if (vis == 1) {
      float red = smoothstep(0.1, 0.3, color.r - max(color.g, color.b));
      vec3 silver = vec3(smoothstep(0.04, 0.92, light)) * 1.06;
      seen = mix(silver, vec3(0.9, 0.03, 0.06) * (0.45 + light), red);
      seen += (grain(unit * 640.0 + fract(time) * 31.0) - 0.5) * 0.07;
    } else if (vis == 2) {
      seen = hueShift(color, time * 1.3 + unit.y * 3.0 + unit.x * 1.5);
      seen = mix(vec3(light), seen, 1.5);
    } else if (vis == 4) {
      seen = mix(vec3(light), color, 0.8) * vec3(0.98, 1.0, 1.08);
      seen *= 0.9 + 0.1 * sin(unit.y * 700.0);
      seen += (grain(unit * 300.0 + fract(time) * 17.0) - 0.5) * 0.06;
    } else if (vis == 5) {
      // Sixty-four colours, dithered in a checker, with the ink kept dark.
      float rows = budgetRows(power);
      vec2 cell = floor(at * vec2(rows * uFrame.x, rows));
      float checker = mod(cell.x + cell.y, 2.0) * 0.5 - 0.25;
      const vec3 W = vec3(0.3, 0.59, 0.11);
      float across = dot(grab(at + vec2(1.0 / (rows * uFrame.x), 0.0)), W);
      float down = dot(grab(at + vec2(0.0, 1.0 / rows)), W);
      float outline = smoothstep(0.07, 0.25, abs(light - across) + abs(light - down));
      vec3 vivid = mix(vec3(light), color, 1.25);
      seen = floor(vivid * 3.0 + checker * 0.6 + 0.5) / 3.0;
      seen *= 1.0 - outline * 0.55;
    } else if (vis == 6) {
      vec3 cold = mix(vec3(0.02, 0.0, 0.2), vec3(0.6, 0.0, 0.55), smoothstep(0.0, 0.35, light));
      vec3 warm = mix(vec3(1.0, 0.25, 0.0), vec3(1.0, 0.95, 0.3), smoothstep(0.55, 0.9, light));
      seen = mix(cold, warm, smoothstep(0.3, 0.6, light));
    } else if (vis == 7) {
      // Everything is green code, except the weather: that stays red.
      float red = smoothstep(0.12, 0.36, color.r - max(color.g, color.b));
      vec3 code = vec3(0.1, 1.0, 0.34) * (pow(light, 2.3) * 1.5 + 0.025)
        + vec3(0.7, 0.15, 0.6) * pow(light, 7.0);
      seen = mix(code, color * vec3(1.1, 0.45, 0.45), red);
      seen *= 0.93 + 0.07 * sin(unit.y * uFrame.w * 1.5);
      seen = mix(seen, vec3(0.5, 0.0, 0.04), min(0.75, downpour(unit, time)));
    }
    return mix(color, seen, power);
  }

  void main() {
    float fury = uMood.x;
    float hurt = uMood.y;
    float danger = uMood.z;
    float time = uMood.w;
    float heat = uTrip.x;
    float impact = step(0.0001, uTrip.y);
    // The fight strip keeps a little more of its own colour; the change is
    // spread over a wide band so no edge shows across the screen.
    float lane = smoothstep(uLane.x - 0.3, uLane.x, vUnit.y)
      * (1.0 - smoothstep(uLane.y, uLane.y + 0.3, vUnit.y));
    float mad = uTrip.z * 0.45 * (1.0 - 0.3 * lane);
    int vis = int(uVision.x + 0.5);
    float sight = uVision.y * (1.0 - 0.4 * lane);
    vec2 unit = warp(vUnit, vis, sight, time);
    unit = unit - ripple(vUnit, uShock0) - ripple(vUnit, uShock1);
    // Heat haze, fury shimmer and the slow swim of a mind coming apart.
    unit.x += sin(unit.y * 46.0 + time * 9.0) * (0.0016 * fury + 0.004 * heat);
    unit += vec2(sin(unit.y * 9.0 + time * 2.3), cos(unit.x * 7.0 + time * 1.9))
      * 0.0035 * mad;
    vec2 out2 = unit - 0.5;
    vec2 away = out2 * (0.0008 + fury * 0.004 + hurt * 0.012 + mad * 0.002);
    // A short zoom blur makes big hits and beats lunge at the camera.
    float pull = uFrame.z;
    vec3 color = vec3(grab(unit + away).r, grab(unit).g, grab(unit - away).b);
    if (pull > 0.002) {
      color = color * 0.4
        + grab(unit - out2 * pull * 0.5) * 0.25
        + grab(unit - out2 * pull) * 0.2
        + grab(unit - out2 * pull * 1.6) * 0.15;
    }
    float light = dot(color, vec3(0.3, 0.59, 0.11));
    vec3 hot = mix(vec3(light), color, 1.35) * vec3(1.16, 0.94, 0.8) + vec3(0.05, 0.0, 0.0);
    color = mix(color, hot, fury * 0.7);
    color = mix(color, color * vec3(1.25, 0.82, 0.5) + vec3(0.12, 0.03, 0.0), heat * 0.75);
    color = mix(vec3(light), color, 1.0 + mad * 0.3);
    color = hueShift(color, sin(time * 0.6) * 0.15 * mad);
    color = tinted(color, vis, sight, time, vUnit, unit);
    // Lights out: one lamp over the pony and not much else.
    vec2 lamp = (vUnit - vec2(0.5, uLamp.x)) * vec2(uFrame.x, 1.0);
    float lit = smoothstep(uLamp.y, uLamp.y * 0.3, length(lamp));
    color *= mix(1.0, max(0.28 + 0.72 * lit, 0.86 * lane), uLamp.z);
    float edge = length((vUnit - 0.5) * vec2(1.0, 1.1)) * 1.35;
    color *= 1.0 - 0.12 * smoothstep(0.7, 1.15, edge);
    // No life meter: the nearer death is, the further in the red creeps.
    float throb = 1.0 - 0.3 * step(0.8, danger) * (0.5 + 0.5 * sin(time * 7.0));
    float rim = smoothstep(mix(0.7, 0.15, danger), mix(1.12, 0.95, danger), edge);
    color = mix(color, vec3(light) * vec3(1.0, 0.86, 0.86), danger * 0.3);
    float red = rim * (1.0 - 0.55 * lane) * min(1.0, danger * 1.6) * throb;
    color = mix(color, vec3(0.62, 0.0, 0.03), red);
    color = mix(color, vec3(0.95, 0.12, 0.1), hurt * 0.4);
    color += vec3(1.0, 0.9, 0.7) * uFrame.y;
    // The impact frame: one beat of stark, inverted ink.
    float ink = 1.0 - smoothstep(0.38, 0.5, light);
    vec3 poster = mix(vec3(0.06, 0.0, 0.05), vec3(1.0, 0.96, 0.9), ink);
    poster = mix(poster, vec3(0.92, 0.05, 0.12), smoothstep(0.25, 0.5, color.r - color.g));
    color = mix(color, poster, impact);
    finalColor = vec4(color, 1.0);
  }
`;

/** A vec4 uniform starting at `x, y, z, w`. */
function vec4(
  x = 0,
  y = 0,
  z = 0,
  w = 0,
): {
  value: Float32Array;
  type: 'vec4<f32>';
} {
  return { value: new Float32Array([x, y, z, w]), type: 'vec4<f32>' };
}

/**
 * The grade as a pass: essential and full at every tier, for it carries the
 * red of dying (there is no life meter) and the impact frames.
 */
const GRADE = definePass({
  id: 'fury-grade',
  essential: true,
  glsl: FRAGMENT,
  uniforms: {
    uShock0: vec4(),
    uShock1: vec4(),
    uMood: vec4(),
    uFrame: vec4(1),
    uTrip: vec4(),
    uLamp: vec4(),
    uVision: vec4(),
    uLane: vec4(),
  },
  mode: () => 'full',
});

/** The standing tone of the scene, set once a frame. */
export interface Tone {
  fury: boolean;
  /** 0..1: how close the pony is to death. There is no other life meter. */
  danger: number;
  /** 0..1: how far the run has slid into delirium. */
  madness: number;
  /** True while the level's lights are out. */
  dark: boolean;
  /** The lamp: how far down the screen it hangs and its reach, in screen heights. */
  lamp: { y: number; reach: number };
  /** Which vision the level is seen through: 0 for none, else its number. */
  vision: number;
  /**
   * The strip the fight happens in, as shares of the screen's height. Visions,
   * delirium, darkness and the red of dying all go easy on it.
   */
  lane: { top: number; bottom: number };
}

/**
 * The colour grade over the whole scene: shockwaves, the heat of a rampage,
 * impact frames, zoom blur, the red that closes in on a dying pony, and a
 * slow drift into psychedelia as a run goes on.
 */
export class Grade {
  readonly filter: Filter;
  private readonly shocks: readonly Float32Array[];
  private readonly mood: Float32Array;
  private readonly frame: Float32Array;
  private readonly trip: Float32Array;
  private readonly lamp: Float32Array;
  private readonly vision: Float32Array;
  private readonly lane: Float32Array;
  private next = 0;
  private fury = 0;
  private danger = 0;
  private madness = 0;
  private scorch = 0;
  private dark = 0;
  private tone: Tone = {
    fury: false,
    danger: 0,
    madness: 0,
    dark: false,
    lamp: { y: 0.6, reach: 0.6 },
    vision: 0,
    lane: { top: 0.5, bottom: 0.8 },
  };

  /** The grade on `host`'s level scope. */
  constructor(host: Pick<RenderHost, 'passes' | 'scope'>) {
    const pass = host.passes.use(GRADE, host.scope('level'));
    // The whole scene goes through the grade: it is drawn at 1 CSS px, as
    // the scene always was, whatever the screen's density.
    pass.filter.resolution = 1;
    this.filter = pass.filter;
    const u = pass.uniforms;
    this.shocks = [u.uShock0, u.uShock1];
    this.mood = u.uMood;
    this.frame = u.uFrame;
    this.trip = u.uTrip;
    this.lamp = u.uLamp;
    this.vision = u.uVision;
    this.lane = u.uLane;
  }

  /** Starts a ring at a point given 0..1 across the screen. */
  shock(x: number, y: number, strength: number) {
    const slot = this.shocks[this.next];
    this.next = (this.next + 1) % this.shocks.length;
    slot?.set([x, y, 0, strength]);
  }

  /** Flashes the screen red, for a hit taken. */
  wound() {
    this.mood[1] = 1;
  }

  /** Flashes the screen white, for something enormous. */
  flash(amount: number) {
    this.frame[1] = Math.max(this.frame[1] ?? 0, amount);
  }

  /** Smears the picture towards the camera for a moment. */
  lunge(amount: number) {
    this.frame[2] = Math.max(this.frame[2] ?? 0, amount);
  }

  /** Holds a stark inverted frame for `seconds`. */
  impact(seconds: number) {
    this.trip[1] = Math.max(this.trip[1] ?? 0, seconds);
  }

  /** Bakes the scene orange while something burns; fades on its own. */
  heat(amount: number) {
    this.scorch = Math.max(this.scorch, amount);
  }

  /** Sets the standing tone for this frame. */
  set(tone: Tone) {
    this.tone = tone;
  }

  /** Fades the old vision out before the new one fades in. */
  private see(dt: number) {
    const shown = this.vision[0] ?? 0;
    const power = this.vision[1] ?? 0;
    if (shown === this.tone.vision) {
      this.vision[1] = shown === 0 ? 0 : Math.min(1, power + dt * 1.2);
      return;
    }
    this.vision[1] = Math.max(0, power - dt * 2.5);
    if ((this.vision[1] ?? 0) <= 0) this.vision[0] = this.tone.vision;
  }

  /** Advances rings and eases the tone for this frame. */
  update(dt: number, time: number, width: number, height: number) {
    this.frame[0] = width / Math.max(1, height);
    this.frame[3] = height;
    this.frame[1] = Math.max(0, (this.frame[1] ?? 0) - dt * 3.5);
    this.frame[2] = Math.max(0, (this.frame[2] ?? 0) - dt * 0.5);
    for (const shock of this.shocks) {
      shock[2] = (shock[2] ?? 0) + dt * 1.5;
      shock[3] = Math.max(0, (shock[3] ?? 0) - dt * 1.7);
    }
    const ease = Math.min(1, dt * 6);
    this.fury += ((this.tone.fury ? 1 : 0) - this.fury) * ease;
    this.danger += (this.tone.danger - this.danger) * Math.min(1, dt * 3);
    this.madness += (this.tone.madness - this.madness) * Math.min(1, dt * 2);
    this.scorch = Math.max(0, this.scorch - dt * 1.4);
    this.mood[0] = this.fury;
    this.mood[1] = Math.max(0, (this.mood[1] ?? 0) - dt * 3);
    this.mood[2] = this.danger;
    this.mood[3] = time;
    const held = (this.trip[1] ?? 0) - dt;
    this.trip[0] = Math.min(1, this.scorch);
    this.trip[1] = Math.max(0, held);
    this.trip[2] = this.madness;
    this.dark += ((this.tone.dark ? 1 : 0) - this.dark) * Math.min(1, dt * 2);
    this.lamp.set([this.tone.lamp.y, this.tone.lamp.reach, this.dark, 0]);
    this.lane.set([this.tone.lane.top, this.tone.lane.bottom, 0, 0]);
    this.see(dt);
  }
}
