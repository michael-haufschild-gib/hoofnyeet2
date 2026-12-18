import { Filter, Texture } from 'pixi.js';
import { PASS_VERTEX } from '../../../../../packages/render/src/index';
import { FIRE_HASH } from '../fx/fire-noise';
import { DETONATION } from '../fx/detonation';

/** Seconds from the first scorch to the screen being whole again. */
const LIFE = 1.5;

function vec4(x: number, y: number) {
  return {
    value: new Float32Array([x, y, 0, 0]),
    type: 'vec4<f32>' as const,
  };
}

function ramp(from: number, to: number, value: number) {
  const k = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return k * k * (3 - 2 * k);
}

/**
 * The classic game's detonation: the picture burns open like paper on the
 * flat next door and its startled lodger, then a fresh print feeds down.
 */
export class Rupture {
  readonly filter = Filter.from({
    // The detonation reads the varyings by their old names; the kit's filter
    // stage hands the same values as vUnit and vSize. highp keeps the fire
    // hash's noise, and every WebGL2 fragment stage has it.
    gl: {
      vertex: PASS_VERTEX,
      fragment:
        '#define vFilterCoord vUnit\n#define vFilterSize vSize\n' +
        FIRE_HASH +
        DETONATION,
      preferredFragmentPrecision: 'highp',
    },
    resolution: 'inherit',
    padding: 0,
    resources: {
      uVisitor: Texture.WHITE.source,
      delivery: {
        uBlast: vec4(0.5, 0.5),
        uGuest: vec4(0.6, 0),
        uScale: { value: 1, type: 'f32' },
        uMint: { value: 0, type: 'f32' },
      },
    },
  });
  private age = LIFE;
  private at = { x: 0.5, y: 0.5 };

  constructor() {
    this.filter.enabled = false;
  }

  /** Tears the screen open at a point given 0..1 across it. */
  fire(lodger: Texture, x: number, y: number) {
    this.filter.resources.uVisitor = lodger.source;
    this.at = { x, y };
    this.age = 0;
    this.filter.enabled = true;
  }

  /** Advances the tear; it mends and switches itself off. */
  update(dt: number) {
    if (!this.filter.enabled) return;
    this.age += dt;
    const age = this.age;
    if (age >= LIFE) {
      this.filter.enabled = false;
      return;
    }
    const stay = 1 - ramp(0.11, 0.42, age);
    const arrival = ramp(0.24, 0.402, age);
    const jump = ramp(0.265, 0.395, age) * (1 - ramp(0.395, 0.564, age));
    const settle =
      Math.sin((age - 0.39) * 23) * Math.exp(-Math.max(0, age - 0.39) * 7);
    const controls = this.filter.resources.delivery.uniforms;
    controls.uBlast.set([
      0.5 + (this.at.x - 0.5) * stay,
      0.5 + (this.at.y - 0.5) * stay,
      age,
      0,
    ]);
    controls.uGuest.set([
      0.495 + arrival * 0.125 + 0.091 * jump,
      0.067 * (1 - arrival) - 0.041 * jump,
      0.073 * settle,
      0,
    ]);
  }
}
