import type { Filter } from 'pixi.js';
import {
  type RenderHost,
  definePass,
  reclaimLargeTargets,
  unownedPass,
} from '../../../../../packages/render/src/index';
import { FIRE_HASH } from '../fx/fire-noise';
import { LODGER } from '../fx/lodger';
import { DETONATION } from '../fx/detonation';
import type { FuryArt } from '../art';
import type { Layout } from '../stage';

/** Seconds from the first scorch to the screen being whole again. */
const LIFE = 1.5;

function vec4(
  x: number,
  y: number,
): {
  value: Float32Array;
  type: 'vec4<f32>';
} {
  return { value: new Float32Array([x, y, 0, 0]), type: 'vec4<f32>' };
}

function ramp(from: number, to: number, value: number) {
  const k = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return k * k * (3 - 2 * k);
}

// The startled eyes close on the landing. The new gaze starts behind the lids.
const BLINKS = [0.48, 0.5, 0.52, 0.46];

/** Two soap bubbles with separate launch times settle over the duck's eyes. @hot */
function goggles(age: number, look: Float32Array, prop: Float32Array) {
  const left = ramp(0.36, 0.614, age);
  const right = ramp(0.404, 0.663, age);
  prop[0] = 106 * left;
  prop[1] = -14 * left - 173 * left * (1 - left);
  prop[2] = -124 * right;
  prop[3] = -70 * right - 110 * right * (1 - right);
  look[2] = 0.04 + 0.31 * ramp(0.79, 0.876, age);
  look[3] = -0.32 + 0.54 * ramp(0.72, 0.86, age);
}

/** The gaze starts behind the lids and follows the moving prop back to Buttercup. @hot */
function startle(age: number, look: Float32Array, prop: Float32Array) {
  const role = look[0] ?? 0;
  const shut = BLINKS[role] ?? 0.48;
  look[1] =
    ramp(shut - 0.048, shut - 0.01, age) *
    (1 - ramp(shut + 0.018, shut + 0.08, age));
  if (role === 0) goggles(age, look, prop);
  else swing(role, age, look, prop);
  if (age < shut) {
    look[2] = 0;
    look[3] = 0;
  }
}

/** Translation and the sine and cosine of a single hinge, shared by every fragment. @hot */
function swing(
  role: number,
  age: number,
  look: Float32Array,
  prop: Float32Array,
) {
  prop[0] = 0;
  prop[1] = 0;
  let angle: number;
  if (role === 1) {
    // The monocle swings from the last bead of its chain.
    angle =
      1.27 * ramp(0.387, 0.65, age) -
      0.82 * ramp(0.65, 0.872, age) +
      0.31 * ramp(0.872, 1.051, age);
    const glance = ramp(0.755, 0.845, age);
    look[2] = 0.36 - 0.64 * glance;
    look[3] = 0.23 * angle - 0.34 + 0.27 * glance;
  } else if (role === 2) {
    // The crown lands crooked on a curler.
    const hop = Math.max(0, Math.min(1, (age - 0.385) / 0.369));
    const settle = ramp(0.754, 0.893, age);
    prop[0] = -79 * hop;
    prop[1] = 9 * hop - 137 * hop * (1 - hop) - 4 * settle;
    angle = -0.79 * hop + 0.34 * settle;
    look[2] = -0.38 * ramp(0.506, 0.687, age) + 0.7 * ramp(0.771, 0.866, age);
    look[3] = -0.35 + 0.52 * ramp(0.758, 0.875, age);
  } else {
    // The receiver recoils around the cord and checks against the cuff.
    angle =
      0.36 * ramp(0.407, 0.574, age) -
      0.16 * ramp(0.574, 0.759, age) +
      0.054 * ramp(0.759, 0.874, age);
    look[2] = 0.43 - 0.64 * ramp(0.761, 0.843, age);
    look[3] = 0.11;
  }
  prop[2] = Math.cos(angle);
  prop[3] = Math.sin(angle);
}

/** The loader can compile the nuclear tear without ever enabling the live filter. */
export const RUPTURE = definePass({
  id: 'fury-rupture',
  essential: false,
  plane: 'scene',
  // The detonation reads the kit's varyings by their old names. highp keeps
  // the fire hash's noise, and every WebGL2 fragment stage has it.
  glsl:
    '#define vFilterCoord vUnit\n#define vFilterSize vSize\n' +
    FIRE_HASH +
    LODGER +
    DETONATION,
  precision: 'highp',
  samplers: ['uVisitor'],
  uniforms: {
    uBlast: vec4(0.5, 0.5),
    uGuest: vec4(0.6, 0),
    uLook: vec4(0, 0),
    uProp: vec4(0, 0),
    uScale: { value: 1, type: 'f32' },
    uMint: { value: 0, type: 'f32' },
  },
  mode: () => 'full',
});

/**
 * The classic game's detonation: the picture burns open like paper on the
 * flat next door and its startled lodger, then a fresh print feeds down.
 */
export class Rupture {
  // Unowned: it switches itself on and off, which a tier change must not undo.
  private readonly pass = unownedPass(RUPTURE);
  readonly filter: Filter = this.pass.filter;
  private age = LIFE;
  private at = { x: 0.5, y: 0.5 };

  private readonly host?: Pick<RenderHost, 'renderer'>;

  constructor(host?: Pick<RenderHost, 'renderer'>) {
    this.host = host;
    this.filter.enabled = false;
  }

  /** Releases the sampler's binding to its visitor or the shared white texture. */
  dispose() {
    this.pass.dispose();
  }

  /** Tears the screen open at a point given 0..1 across it. */
  fire(art: FuryArt, roll: number, x: number, y: number) {
    // Both shots in a volley can use the same full-screen target.
    if (!this.filter.enabled) reclaimLargeTargets(this.host?.renderer);
    const lodger = Math.floor(roll * BLINKS.length);
    this.filter.resources.uVisitor = art.get(
      '/arcade/lodger-' + lodger + '.webp',
    ).source;
    this.pass.uniforms.uLook[0] = lodger;
    this.at = { x, y };
    this.age = 0;
    this.filter.enabled = true;
  }

  /** Fit the lodger's eyes between the billing and Buttercup's head. @hot */
  update(dt: number, layout: Layout) {
    if (!this.filter.enabled) return;
    this.age += dt;
    const age = this.age;
    if (age >= LIFE) {
      this.filter.enabled = false;
      reclaimLargeTargets(this.host?.renderer);
      return;
    }
    const stay = 1 - ramp(0.11, 0.42, age);
    const arrival = ramp(0.24, 0.402, age);
    const jump = ramp(0.265, 0.395, age) * (1 - ramp(0.395, 0.564, age));
    const settle =
      Math.sin((age - 0.39) * 23) * Math.exp(-Math.max(0, age - 0.39) * 7);
    const { uBlast, uGuest, uLook, uProp } = this.pass.uniforms;
    startle(age, uLook, uProp);
    const short = Math.min(layout.width, layout.height);
    const gap = (layout.sky.bout.bottom + layout.lane) * 0.5;
    const eye = (gap - layout.height * 0.5) / short;
    uBlast[0] = 0.5 + (this.at.x - 0.5) * stay;
    uBlast[1] = 0.5 + (this.at.y - 0.5) * stay;
    uBlast[2] = age;
    uGuest[0] = 0.495 + arrival * 0.125 + 0.091 * jump;
    uGuest[1] = eye + 0.171 + 0.067 * (1 - arrival) - 0.016 * jump;
    uGuest[2] = 0.073 * settle;
    // Give the flying prop the outside edge and the pony the middle.
    // The widest pose occupies 0.36 on either side of the face.
    const side = (uLook[0] ?? 0) % 2 === 0 ? -1 : 1;
    uGuest[3] = side * Math.min(0.37, (layout.width * 0.5) / short - 0.38);
  }
}
