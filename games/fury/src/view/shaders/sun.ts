import { Sprite, Texture } from 'pixi.js';
import {
  definePass,
  unownedPass,
} from '../../../../../packages/render/src/index';

const FRAGMENT = `
  uniform vec4 uSun;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float n = 0.0;
    float a = 0.56;
    for (int i = 0; i < 3; i++) {
      n += a * noise(p);
      p = p * 2.7 + vec2(3.1, 8.7);
      a *= 0.47;
    }
    return n;
  }

  void main() {
    vec2 p = (vUnit - 0.5) * 2.0;
    float t = uSun.x;
    float r = length(p);
    float a = atan(p.y, p.x);
    // Flames lick outwards from a boiling disc.
    float lick = fbm(vec2(a * 2.6 + sin(t) * 0.4, r * 3.4 - t * 2.6));
    float corona = smoothstep(0.98, 0.4, r + (0.5 - lick) * 0.55);
    float rays = pow(max(0.0, sin(a * 11.0 + t * 1.7)), 6.0) * smoothstep(1.0, 0.45, r);
    float disc = smoothstep(0.5, 0.47, r);
    float boil = fbm(p * 4.2 + vec2(t * 0.7, -t * 0.5));
    vec3 surface = mix(vec3(1.0, 0.5, 0.04), vec3(1.0, 0.96, 0.55), boil);
    vec3 fire = mix(vec3(1.0, 0.2, 0.02), vec3(1.0, 0.82, 0.22), corona);
    vec3 color = mix(fire, surface, disc);
    // It is furious, and it is enjoying this.
    float ax = abs(p.x);
    float brow = smoothstep(0.0, 0.02, p.y + 0.2 - (0.3 - ax) * 0.55);
    float eye = smoothstep(0.085, 0.07, length(vec2(ax - 0.17, (p.y + 0.07) * 1.3))) * brow;
    float pupil = smoothstep(0.03, 0.022, length(vec2(ax - 0.165, p.y + 0.05)));
    float curve = 0.25 - p.x * p.x * 1.3;
    float lips = smoothstep(0.075, 0.06, abs(p.y - curve)) * step(ax, 0.32);
    float teeth = step(0.5, fract(p.x * 9.0 + 0.25)) * smoothstep(0.05, 0.04, abs(p.y - curve));
    vec3 face = mix(vec3(0.24, 0.03, 0.0), vec3(1.0, 0.98, 0.9), max(pupil, teeth * 0.9));
    color = mix(color, face, max(eye, lips) * disc);
    // The next sun along is a blue giant.
    vec3 cold = vec3(dot(color, vec3(0.3, 0.59, 0.11))) * vec3(0.6, 0.85, 1.3)
      + color.bgr * 0.3;
    color = mix(color, cold, uSun.z);
    float alpha = clamp(max(disc, corona * 0.92) + rays * 0.5, 0.0, 1.0) * uSun.y;
    finalColor = vec4(color * alpha, alpha);
  }
`;

const SUN = definePass({
  id: 'fury-sun',
  essential: false,
  glsl: FRAGMENT,
  uniforms: {
    uSun: { value: new Float32Array([0, 1, 0, 0]), type: 'vec4<f32>' },
  },
  mode: () => 'full',
});

/** A procedural, ill-tempered sun. Size the sprite; the shader fills it. */
export class SunDisc {
  readonly view = new Sprite(Texture.WHITE);
  private readonly state: Float32Array;

  constructor() {
    // Unowned: the cast, the doom sky and the super each make their own, out of the render host's reach.
    const pass = unownedPass(SUN);
    this.state = pass.uniforms.uSun;
    this.view.anchor.set(0.5);
    this.view.filters = [pass.filter];
    this.view.once('destroyed', () => pass.dispose());
  }

  /**
   * Sets the clock that boils the surface, how solid the sun is and how far
   * (0..1) it has turned into a blue giant.
   */
  update(time: number, power: number, cold = 0) {
    this.state[0] = time;
    this.state[1] = power;
    this.state[2] = cold;
  }
}
