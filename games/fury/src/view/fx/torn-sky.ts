import { ease } from '../../../../../packages/core/src/index';
import { KNOCKOUT_CUES } from '../../content/finish';
import { ArenaQuad, centredEffect } from './quad';

// An aperture through the paper set. Its torn edge is fixed to the page,
// so it opens and closes with no crawling noise along the silhouette.
const PAGE = `
  in vec2 vUV;
  in vec4 vColor;
  out vec4 finalColor;
  uniform vec4 uSheet;
  uniform vec4 uCut;
  uniform vec4 uBlast;

  float zig(float v) {
    return abs(fract(v) * 2.0 - 1.0);
  }

  void main(void) {
    vec2 point = (vUV - uSheet.xy) * uSheet.zw;
    float r = length(point);
    float arc = atan(point.y, point.x + 0.00001) * 0.1591549431;
    float ridge = zig(9.0 * arc) + 0.64 * zig(23.0 * arc) + 0.15 * zig(93.0 * arc);
    float tip = r * uBlast.x * (0.77 + 0.22 * ridge);
    float edge = min(uCut.x - tip, tip - uCut.y) * uBlast.y;
    if (edge <= 0.0) {
      finalColor = vec4(0.0);
      return;
    }

    // Slow the rotation as the die closes. The linework rushes out
    // through the dots on the exact frame the boss comes apart.
    float snap = uCut.z;
    float sweep = arc + uCut.w + 0.024 * r * (1.0 - 1.6 * snap);
    float flare = zig(16.0 * sweep);
    float rake = zig(41.0 * sweep + 0.08);
    float chip = zig(7.0 * arc - 0.3);
    float band = smoothstep(0.47, 0.51, flare + 0.12 * chip);
    float shadow = smoothstep(0.26, 0.83, r + band * 0.28);
    vec3 butter = vec3(1.0, 0.96, 0.64);
    vec3 cherry = mix(vec3(1.0,0.29,0.09), vec3(0.95,0.04,0.39), uBlast.z);
    vec3 stripe = mix(vec3(1.0,0.69,0.035), vec3(0.05,0.88,0.93), uBlast.w);
    vec3 ink = vec3(0.23,0.045,0.18);
    vec3 outer = mix(stripe, cherry, band);
    vec3 colour = mix(butter, outer, smoothstep(0.03,0.52,r + 0.12 * band));

    vec2 print = (vUV - 0.5) * uSheet.zw;
    vec2 dotAt = fract(mat2(0.8,0.6,-0.6,0.8) * print * 62.0) - 0.5;
    float dotInk = 1.0 - smoothstep(0.25,0.37,length(dotAt));
    colour = mix(colour, ink, 0.36 * dotInk * shadow);
    float mark = 0.64 + 0.46 * zig(5.0 * arc) - 0.34 * r;
    float brush = smoothstep(mark, mark + 0.05, rake);
    float wind = zig(15.0 * arc + 0.17) * 0.53;
    float blast = r - wind - snap * 1.42;
    float streak = 1.0 - smoothstep(0.08,0.103,abs(blast));
    colour = mix(colour, ink, 0.8 * brush * shadow);
    colour = mix(colour, butter, streak * smoothstep(0.14,0.47,r));
    colour = mix(colour, butter, smoothstep(0.91,0.99,flare) * shadow * 0.9);

    float white = 1.0 - smoothstep(0.012,0.015,edge);
    float seam = (1.0 - white) * (1.0 - smoothstep(0.02,0.025,edge));
    colour = mix(colour, ink, seam);
    colour = mix(colour, vec3(1.0,0.98,0.86), white);
    finalColor = vec4(colour, 1.0) * smoothstep(0.0,0.003,edge) * vColor;
  }
`;

/** The arena only tears open for the final knockout. The cut never samples the fight. */
export class TornSky extends ArenaQuad {
  private readonly sheet = new Float32Array([0.5, 0.5, 1, 1]);
  private readonly cut = new Float32Array([1, -1, 0, 0]);
  private readonly blast = new Float32Array([1, 1, 0, 0]);
  readonly view = centredEffect('torn-sky', PAGE, {
    sky: {
      uSheet: { value: this.sheet, type: 'vec4<f32>' },
      uCut: { value: this.cut, type: 'vec4<f32>' },
      uBlast: { value: this.blast, type: 'vec4<f32>' },
    },
  });

  constructor() {
    super();
    this.view.visible = false;
  }

  /** True only while every corner is solid, so the scenery can skip a draw. @hot */
  pose(
    age: number,
    width: number,
    play: number,
    x: number,
    y: number,
    stop: number,
  ) {
    this.view.visible = age >= 0 && age < 1.18;
    if (!this.view.visible) return false;
    const unit = Math.min(width, play);
    const far = Math.hypot(Math.max(x, width - x), Math.max(y, play - y));
    this.cover(width, play);
    this.sheet[0] = x / width;
    this.sheet[1] = y / play;
    this.sheet[2] = width / unit;
    this.sheet[3] = play / unit;
    this.blast[0] = unit / far;
    this.blast[1] = far / unit;
    this.blast[2] = Math.min(1, stop / 19);
    this.blast[3] = Math.min(1, Math.max(0, (stop - 6) / 15));
    this.cut[0] = ease.outCubic(age / 0.18) * 1.26;
    this.cut[1] = -0.12 + 1.42 * ease.smoothstep((age - 0.72) / 0.46);
    this.cut[2] = ease.outCubic((age - KNOCKOUT_CUES.breakup) / 0.43);
    this.cut[3] = -0.019 * ease.smoothstep(age / KNOCKOUT_CUES.breakup);
    return age >= 0.14 && age <= 0.72;
  }
}
