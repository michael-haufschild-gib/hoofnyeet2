import { centredEffect } from './quad';
import { FIRE_HASH, FIRE_NOISE } from './fire-noise';

const FRAGMENT = `
  in vec2 vUV;
  in vec4 vColor;
  out vec4 finalColor;
  uniform vec3 uSun;
  ${FIRE_HASH}
  ${FIRE_NOISE}

  float falloff(float inner, float outer, float r) {
    return 1.0 - smoothstep(inner, outer, r);
  }

  void main() {
    vec2 p = (vUV - 0.5) * 2.0;
    float t = uSun.x;
    float r = length(p);
    float a = atan(p.y, p.x);
    float ray = sin(a * 11.0 + t * 1.7);
    // The noise field has no matching endpoints at ±π. Let the ray cross
    // the join on its own while the surrounding flames keep boiling.
    float lick = fbm(vec2(a * 2.6 + sin(t) * 0.4, r * 3.4 - t * 2.6));
    float plume = mix(lick, 0.5 + 0.14 * ray, smoothstep(2.94, 3.14, abs(a)));
    float corona = falloff(0.4, 0.98, r + (0.5 - plume) * 0.55);
    float rays = pow(max(0.0, ray), 6.0) * falloff(0.45, 1.0, r);
    float disc = falloff(0.47, 0.5, r);
    // Beyond the soft rim the surface has zero weight. The flames still own alpha.
    float boil = 0.0;
    if (disc > 0.0) boil = fbm(p * 4.2 + vec2(t * 0.7, -t * 0.5));
    vec3 surface = mix(vec3(1.0, 0.5, 0.04), vec3(1.0, 0.96, 0.55), boil);
    vec3 fire = mix(vec3(1.0, 0.2, 0.02), vec3(1.0, 0.82, 0.22), corona);
    vec3 color = mix(fire, surface, disc);
    // It is furious, and it is enjoying this.
    float ax = abs(p.x);
    float brow = smoothstep(0.0, 0.02, p.y + 0.2 - (0.3 - ax) * 0.55);
    float eye = falloff(0.07, 0.085, length(vec2(ax - 0.17, (p.y + 0.07) * 1.3))) * brow;
    float pupil = falloff(0.022, 0.03, length(vec2(ax - 0.165, p.y + 0.05)));
    float curve = 0.25 - p.x * p.x * 1.3;
    float lips = falloff(0.06, 0.075, abs(p.y - curve)) * step(ax, 0.32);
    float teeth = step(0.5, fract(p.x * 9.0 + 0.25)) * falloff(0.04, 0.05, abs(p.y - curve));
    vec3 face = mix(vec3(0.24, 0.03, 0.0), vec3(1.0, 0.98, 0.9), max(pupil, teeth * 0.9));
    color = mix(color, face, max(eye, lips) * disc);
    // The next sun along is a blue giant.
    vec3 cold = vec3(dot(color, vec3(0.3, 0.59, 0.11))) * vec3(0.6, 0.85, 1.3)
      + color.bgr * 0.3;
    color = mix(color, cold, uSun.y);
    float alpha = clamp(max(disc, corona * 0.92) + rays * 0.5, 0.0, 1.0);
    // A mourning band keeps Blue's face distinct against the cyan sky.
    float band = uSun.z * falloff(0.014, 0.032, abs(r - 0.478));
    color = mix(color, vec3(0.04, 0.07, 0.18), band);
    alpha = max(alpha, band);
    finalColor = vec4(color * alpha, alpha) * vColor;
  }
`;

/** Paint in local UVs so a rolling sun neither grows nor slides as its screen bounds change. */
export class SunDisc {
  private readonly state = new Float32Array(3);
  readonly view = centredEffect('solar-disc', FRAGMENT, {
    solar: { uSun: { value: this.state, type: 'vec3<f32>' } },
  });

  constructor(mourning = false) {
    this.state[2] = mourning ? 1 : 0;
  }

  /** Boil the surface in sim time and turn the second Sun blue. */
  update(time: number, cold = 0) {
    this.state[0] = time;
    this.state[1] = cold;
  }
}
