import { EYE_LOCK, EYE_SWEEP, Eyelid } from './eyelid';
import { Graphics, type Texture } from 'pixi.js';
import { Plasma } from '../fx/plasma';
import type { Side } from '../../sim/types/types';
import { Weapon, type Theatre, type Victim } from './weapon';

const LIFE = 1.6;
const NEAR = 130;
const WAIST = -62;

/** Evil eye: a very large eyeball draws a line through everyone's waist. */
export class Laser extends Weapon {
  private readonly eye: Eyelid;
  private readonly muzzle = { x: 0, y: 0 };
  private readonly tip = { x: 0, y: WAIST };
  private readonly ray = new Plasma();
  private readonly scar = new Graphics();
  private firing = false;
  /** How far down the lane the beam cuts. */
  private readonly far: number;

  constructor(on: Theatre, side: Side) {
    super(on, side);
    this.far = this.span * 1.6;
    this.scar.blendMode = 'add';
    on.stage.floor.addChild(this.scar);
    this.eye = new Eyelid(on.art, this.view, side);
    this.view.addChild(this.ray.view);
    this.scar.position.set(side * NEAR, 10);
    this.scar
      .rect(0, -6, 1, 12)
      .fill({ color: 0xff7a1a, alpha: 0.5 })
      .rect(0, -2, 1, 4)
      .fill({ color: 0xfff2a8, alpha: 0.8 });
    this.scar.visible = false;
    on.cues.play('laser-windup');
  }

  /** How far down the lane the beam has cut at a weapon age. */
  private cut(age: number) {
    const k = Math.max(0, Math.min(1, (age - EYE_LOCK) / EYE_SWEEP));
    return NEAR + (this.far - NEAR) * k;
  }

  reach(x: number) {
    const k = (Math.abs(x) - NEAR) / (this.far - NEAR);
    return EYE_LOCK + Math.max(0, Math.min(1, k)) * EYE_SWEEP;
  }

  /** Both halves outlive the beam. The source label identifies the sheet even for a framed actor. */
  private half(texture: Texture, top: boolean) {
    const { x, y, width, height } = texture.frame;
    const cut = Math.round(height / 2);
    return this.on.art.frame(
      texture.source.label,
      x,
      top ? y : y + cut,
      width,
      top ? cut : height - cut,
    );
  }

  /** The top half leaves; the legs stay where they were standing. */
  override finish(victim: Victim) {
    const { gore, arena, cues, roll } = this.on;
    const texture = victim.texture;
    const flip = victim.sprite.scale.x < 0 ? -1 : 1;
    gore.corpse(
      {
        texture: this.half(texture, true),
        x: victim.x,
        y: victim.y - victim.h / 4,
        width: victim.w,
        height: victim.h / 2,
        flip,
        blood: victim.blood,
      },
      'fling',
      this.side,
      0.8,
    );
    const legs = arena.leave(
      this.half(texture, false),
      victim.x,
      victim.w,
      victim.h / 2,
    );
    legs.scale.x *= flip;
    gore.spray(victim.x, WAIST, victim.blood, 22, 0, 1.2);
    gore.spray(victim.x, WAIST, 0xffb020, 8, this.side, 0.9);
    gore.stain(victim.x, 6 + roll() * 20, victim.blood, 1.2);
    arena.crowd.splash(victim.x, victim.blood, 0.45);
    cues.play('laser-burn', roll());
  }

  private fire() {
    this.firing = true;
    const { cues, ink, stage } = this.on;
    cues.play('laser-fire');
    cues.play('laser-purr');
    ink.flash(0.5);
    ink.impact(0.05);
    stage.shake(0.6);
  }

  step(dt: number) {
    this.eye.focus(this.age, this.span, this.sky, this.muzzle);
    if (this.age >= EYE_LOCK && !this.firing) this.fire();
    const live = this.firing && this.age < EYE_LOCK + EYE_SWEEP + 0.12;
    this.tip.x = this.side * this.cut(this.age);
    this.ray.draw(
      this.muzzle,
      this.tip,
      live ? 102 : 0,
      this.age,
      live ? 1 : 0,
      2,
      1,
    );
    this.scar.visible = this.firing;
    this.scar.scale.x = this.tip.x - this.scar.x;
    this.scar.alpha = Math.max(
      0,
      1 - (this.age - EYE_LOCK) / (LIFE - EYE_LOCK),
    );
    if (live) {
      this.on.stage.shake(dt * 2.6);
      this.on.ink.heat(0.5);
    }
    return this.age < LIFE;
  }

  override dispose() {
    this.scar.destroy();
    super.dispose();
  }
}
