import { Sprite, Texture } from 'pixi.js';
import { portalVortex } from '../../../game/effects/shaders/portal-vortex';
import type { Side } from '../../types';
import { unitAt, Weapon, type Theatre, type Victim } from './weapon';

/** Height at which the hole opens. */
const HIGH = -210;
/** Weapon age by which everyone has gone in. */
const SUCK = 1;
const LIFE = 1.65;
const CLOSE = 0.4;
const RING = '/art/sprites/ghost-portal-ring.webp';

/** The black hole: everyone on its side is spaghettified, then burped out. */
export class Vortex extends Weapon {
  private readonly swirl = new Sprite(Texture.WHITE);
  private readonly ring: Sprite;
  private readonly filter = portalVortex();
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
    this.swirl.filters = [this.filter];
    this.ring = new Sprite(on.art.get(RING));
    this.ring.anchor.set(0.5);
    this.ring.position.copyFrom(this.swirl.position);
    this.view.addChild(this.swirl, this.ring);
    on.sound.play('blackhole', 1, 1, 3);
    on.sound.duck();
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
    const { gore, sound } = this.on;
    this.eaten.push(victim.blood);
    gore.spray(this.side * this.out, HIGH, victim.blood, 6, 0, 0.35);
    if (this.eaten.length % 3 === 1) sound.play('vacuum-pack', 0.7, 1.2, 1);
  }

  /** Everything it swallowed comes back out as paste, all at once. */
  private burp() {
    this.burped = true;
    const { gore, grade, stage, sound, arena } = this.on;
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
    sound.play('monster-belch', 1, 0.9, 3);
  }

  step(dt: number) {
    const open = Math.min(1, this.age / 0.25);
    const closing = Math.max(0, (this.age - (LIFE - CLOSE)) / CLOSE);
    const controls = this.filter.resources.portal.uniforms;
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
    this.filter.destroy();
    super.dispose();
  }
}
