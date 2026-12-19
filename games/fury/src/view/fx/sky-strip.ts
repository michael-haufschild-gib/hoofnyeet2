import { Color } from 'pixi.js';
import type { Tier } from '../../../../../packages/core/src/index';
import { PASS_GLSL } from '../../../../../packages/render/src/index';
import { ArenaQuad, centredEffect } from './quad';

const LOOK = {
  clouds: {
    shape: [0.0032, 0.009, 0.006, 0],
    band: [0.16, 0.6, 0.42, 0.74],
    drift: 7,
  },
  haze: {
    shape: [0.0022, 0.006, 0, 0],
    band: [0.45, 0.86, -0.5, 1.3],
    drift: 0,
  },
};

// Only unit coordinates and world opacity shape the wisps. Drawing each
// strip in place keeps the flock between clouds and haze during the fade.
const STRIP = `${PASS_GLSL.hash}${PASS_GLSL.noise}
in vec2 vUV;
in vec4 vColor;
out vec4 finalColor;
uniform vec4 uSheet;
uniform vec4 uInk;
uniform vec4 uShape;
uniform vec4 uBand;
void main() {
  vec2 px = vUV * uSheet.zw;
  vec2 p = vec2(px.x - uSheet.y, px.y) * uShape.xy + vec2(0.0, uSheet.x * uShape.z);
  float n = uShape.w == 0.0 ? fbm(p) : noise(p) * 0.9;
  float body = smoothstep(0.0, uBand.x, vUV.y) * (1.0 - smoothstep(uBand.y, 1.0, vUV.y));
  float a = smoothstep(uBand.z, uBand.w, n) * body * uInk.a;
  finalColor = vec4(uInk.rgb * a, a) * vColor.a;
}
`;

// The painting and flock shake. The sky extends past both edges so that
// its visible noise origin stays at the left edge of the screen.
const BLEED = 48;

/** An untextured cloud or haze band. Full and cheap tiers share the same program through a resize or a fade. */
export class SkyStrip extends ArenaQuad {
  readonly view: ReturnType<typeof centredEffect>;
  private readonly sheet = new Float32Array(4);
  private readonly shape: Float32Array;
  private readonly drift: number;
  private width = 1;
  private top = 0;
  private bottom = 1;

  constructor(kind: keyof typeof LOOK, tint: number, alpha: number) {
    super();
    const look = LOOK[kind];
    this.drift = look.drift;
    this.shape = new Float32Array(look.shape);
    const ink = new Float32Array([...new Color(tint).toRgbArray(), alpha]);
    this.view = centredEffect(
      'sky-strip',
      STRIP,
      {
        sky: {
          uSheet: { value: this.sheet, type: 'vec4<f32>' },
          uShape: { value: this.shape, type: 'vec4<f32>' },
          uBand: { value: new Float32Array(look.band), type: 'vec4<f32>' },
          uInk: { value: ink, type: 'vec4<f32>' },
        },
      },
      'mediump',
    );
  }

  /** Keep the original CSS bounds for a quality change between layout and draw. */
  fit(width: number, top: number, bottom: number) {
    this.width = width;
    this.top = top;
    this.bottom = Math.max(top + 1, bottom);
  }

  /** Match the clipped, outward-rounded device pixels of the filter area. @hot */
  frame(
    scroll: number,
    time: number,
    sway: number,
    tier: Tier,
    surface: { screen: { width: number; height: number }; resolution: number },
  ) {
    this.view.visible = tier < 2;
    if (!this.view.visible) return;
    const { screen, resolution: r } = surface;
    const left = Math.floor(Math.max(0, sway - BLEED) * r) / r;
    const right =
      Math.ceil(Math.min(screen.width, this.width + sway + BLEED) * r) / r;
    const top = Math.floor(Math.max(0, this.top) * r) / r;
    const bottom = Math.ceil(Math.min(screen.height, this.bottom) * r) / r;
    const w = right - left;
    const h = bottom - top;
    this.view.position.set(left + w / 2 - sway, top + h / 2);
    this.view.scale.set(w, h);
    this.sheet[0] = time;
    this.sheet[1] = scroll - this.drift * time;
    this.sheet[2] = w;
    this.sheet[3] = h;
    this.shape[3] = tier;
  }
}
