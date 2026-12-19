import type { Filter, Texture } from 'pixi.js';
import {
  definePass,
  reclaimLargeTargets,
  unownedPass,
} from '../../../../../packages/render/src/index';
import { FIRE_HASH } from '../fx/fire-noise';
import { DETONATION } from '../fx/detonation';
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

const RUPTURE = definePass({
  id: 'fury-rupture',
  essential: false,
  // The detonation reads the kit's varyings by their old names. highp keeps
  // the fire hash's noise, and every WebGL2 fragment stage has it.
  glsl:
    '#define vFilterCoord vUnit\n#define vFilterSize vSize\n' +
    FIRE_HASH +
    DETONATION,
  precision: 'highp',
  samplers: ['uVisitor'],
  uniforms: {
    uBlast: vec4(0.5, 0.5),
    uGuest: vec4(0.6, 0),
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

  constructor() {
    this.filter.enabled = false;
  }

  /** Releases the sampler's binding to its visitor or the shared white texture. */
  dispose() {
    this.pass.dispose();
  }

  /** Tears the screen open at a point given 0..1 across it. */
  fire(lodger: Texture, x: number, y: number) {
    // Both shots in a volley can use the same full-screen target.
    if (!this.filter.enabled) reclaimLargeTargets();
    this.filter.resources.uVisitor = lodger.source;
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
      reclaimLargeTargets();
      return;
    }
    const stay = 1 - ramp(0.11, 0.42, age);
    const arrival = ramp(0.24, 0.402, age);
    const jump = ramp(0.265, 0.395, age) * (1 - ramp(0.395, 0.564, age));
    const settle =
      Math.sin((age - 0.39) * 23) * Math.exp(-Math.max(0, age - 0.39) * 7);
    const { uBlast, uGuest } = this.pass.uniforms;
    const short = Math.min(layout.width, layout.height);
    const gap = (layout.sky.bout.bottom + layout.lane) * 0.5;
    const eye = (gap - layout.height * 0.5) / short;
    uBlast[0] = 0.5 + (this.at.x - 0.5) * stay;
    uBlast[1] = 0.5 + (this.at.y - 0.5) * stay;
    uBlast[2] = age;
    uGuest[0] = 0.495 + arrival * 0.125 + 0.091 * jump;
    uGuest[1] = eye + 0.171 + 0.067 * (1 - arrival) - 0.016 * jump;
    uGuest[2] = 0.073 * settle;
  }
}
