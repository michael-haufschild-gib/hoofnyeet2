import { Sprite, Texture } from 'pixi.js';
import {
  definePass,
  unownedPass,
} from '../../../../../packages/render/src/index';
import type { Side } from '../../sim/types/types';
import { unitAt, Weapon, type Theatre, type Victim } from './weapon';

/** Height at which the hole opens. */
const HIGH = -210;
/** Weapon age by which everyone has gone in. */
const SUCK = 1;
const LIFE = 1.65;
const CLOSE = 0.4;
const RING = '/art/sprites/ghost-portal-ring.webp';

// Polar arms/ring noise adapted with permission from Slot's featurePortalVortexFilter.
// The one-second collapse matches the existing black-hole release physics.
/**
 * The swirl, painted onto a transparent node rather than over the scene.
 * `uAge` is seconds since the release (arms wind in for the first second,
 * then collapse outward), `uTime` seconds for the spin, `uOpacity` and
 * `uGhost` 0..1 weights, `uGhost` shifting the look from black hole toward
 * ghost. Its hash multiplies by over 200 and keeps the fraction, which
 * mediump would round away, so it runs at highp.
 */
const PORTAL = definePass({
  id: 'portal-vortex',
  essential: false,
  precision: 'highp',
  glsl: `float hash(vec2 p) {
  p = fract(p * vec2(217.17, 311.41));
  p += dot(p, p + 43.27);
  return fract(p.x * p.y);
}
uniform float uAge;
uniform float uTime;
uniform float uOpacity;
uniform float uGhost;
const float TAU = 6.28318530718;
void main() {
  vec2 p = vUnit - 0.5;
  float r = length(p);
  float a = r > 0.0 ? atan(p.y, p.x) : 0.0;
  float release = max(0.0, uAge - 1.0);
  float charge = min(1.0, uAge);
  float ringRadius = 0.30 - charge * charge * 0.11 + release * 0.9;
  ringRadius = mix(ringRadius, 0.29, uGhost);
  float wobble = sin(a * 7.0 + uTime * 8.0) * 0.007;
  float ringOffset = (r - ringRadius - wobble) / 0.014;
  float ring = exp(-ringOffset * ringOffset);
  float spin = uTime * (9.0 + charge * 7.0) - release * 70.0;
  float phase = a * 4.0 + r * 36.0 + spin;
  float arms = pow(max(0.0, 0.5 + 0.5 * sin(phase)), 3.0);
  float aperture = smoothstep(0.055, 0.14, r) * (1.0 - smoothstep(0.33, 0.48, r));
  float spiral = arms * aperture;
  float cell = floor((a / TAU + 0.5) * 34.0);
  float sparkRadius = fract(hash(vec2(cell, 6.2)) - uTime * 0.55) * 0.42;
  float sparkOffset = (r - sparkRadius) / 0.006;
  float spark = exp(-sparkOffset * sparkOffset);
  spark *= pow(max(0.0, cos(a * 34.0)), 24.0) * aperture;
  vec3 purple = vec3(0.56, 0.29, 0.92);
  vec3 mint = vec3(0.36, 1.0, 0.79);
  vec3 color = mix(purple, mint, clamp(arms * 0.65 + ring * 0.5 + uGhost * 0.7, 0.0, 1.0));
  color = mix(color, vec3(1.0, 0.98, 0.76), clamp(spark + ring * 0.5, 0.0, 1.0));
  float alpha = clamp(spiral * 0.7 + ring * 0.9 + spark * 0.9, 0.0, 1.0) * uOpacity;
  finalColor = vec4(color * alpha, alpha);
}
`,
  uniforms: {
    uAge: { value: 0, type: 'f32' },
    uTime: { value: 0, type: 'f32' },
    uOpacity: { value: 0, type: 'f32' },
    uGhost: { value: 0, type: 'f32' },
  },
  mode: () => 'full',
});

/** The black hole: everyone on its side is spaghettified, then burped out. */
export class Vortex extends Weapon {
  private readonly swirl = new Sprite(Texture.WHITE);
  private readonly ring: Sprite;
  private readonly swirlPass = unownedPass(PORTAL);
  private readonly eaten: number[] = [];
  private burped = false;
  /** Distance from the pony at which it opens. */
  private readonly out: number;

  constructor(on: Theatre, side: Side) {
    super(on, side);
    this.out = Math.min(350, this.span * 0.7);
    this.swirl.anchor.set(0.5);
    this.swirl.setSize(680, 680);
    this.swirl.position.set(side * this.out, HIGH);
    // The swirl is soft, so it shades at resolution 1 whatever the screen's:
    // at a retina screen's 2 it would shade four times the pixels.
    this.swirlPass.filter.resolution = 1;
    this.swirl.filters = [this.swirlPass.filter];
    this.ring = new Sprite(on.art.get(RING));
    this.ring.anchor.set(0.5);
    this.ring.position.copyFrom(this.swirl.position);
    this.view.addChild(this.swirl, this.ring);
    on.cues.play('vortex-open');
  }

  reach(_x: number, index: number) {
    return Math.min(SUCK, 0.45 + index * 0.07);
  }

  override doom(victim: Victim, k: number) {
    const ease = k * k;
    const cx = this.side * this.out;
    const orbit = (1 - ease) * 80 * k;
    const angle = this.age * 13 + victim.index * 1.3;
    victim.sprite.position.set(
      victim.x + (cx - victim.x) * ease + Math.cos(angle) * orbit,
      victim.y + (HIGH - victim.y) * ease + Math.sin(angle) * orbit,
    );
    const shrink = 1 - ease * 0.82;
    victim.sprite.width = victim.w * shrink * (1 - ease * 0.5);
    victim.sprite.height = victim.h * shrink * (1 + ease * 1.2);
    victim.sprite.rotation = ease * 9 * this.side;
  }

  override finish(victim: Victim) {
    const { gore, cues } = this.on;
    this.eaten.push(victim.blood);
    gore.spray(this.side * this.out, HIGH, victim.blood, 6, 0, 0.35);
    if (this.eaten.length % 3 === 1) cues.play('vortex-suck');
  }

  /** Everything it swallowed comes back out as paste, all at once. */
  private burp() {
    this.burped = true;
    const { gore, grade, stage, cues, arena } = this.on;
    const cx = this.side * this.out;
    const back = -this.side;
    for (const blood of this.eaten.slice(0, 12)) {
      gore.spray(cx, HIGH, blood, 28, back, 1.6);
      gore.giblets(cx, HIGH, blood, 3, back);
      arena.crowd.splash(cx + back * 200, blood, 0.5);
    }
    gore.onSmack(cx * 0.4, -160, this.eaten[0] ?? 0xc81e2e);
    const at = unitAt(this.on, cx, HIGH);
    grade.shock(at.x, at.y, 1.8);
    grade.flash(0.45);
    grade.impact(0.07);
    stage.shake(0.9);
    cues.play('vortex-belch');
  }

  step(dt: number) {
    const open = Math.min(1, this.age / 0.25);
    const closing = Math.max(0, (this.age - (LIFE - CLOSE)) / CLOSE);
    const controls = this.swirlPass.uniforms;
    controls.uAge = closing > 0 ? 1 + closing * 0.7 : Math.min(0.98, this.age);
    controls.uTime = this.age;
    controls.uOpacity = open * (1 - closing * closing);
    const size =
      300 * open * (1 - closing) * (1 + Math.sin(this.age * 21) * 0.06);
    this.ring.setSize(size * 0.8, size);
    this.ring.rotation = this.age * 4 * this.side;
    this.on.stage.shake(dt * 1.4);
    if (closing > 0 && !this.burped) this.burp();
    return this.age < LIFE;
  }

  override dispose() {
    this.swirlPass.dispose();
    super.dispose();
  }
}
