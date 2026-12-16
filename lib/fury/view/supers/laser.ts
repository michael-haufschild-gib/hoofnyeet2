import { Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import { Plasma } from '../../../game/effects/shaders/plasma';
import type { Side } from '../../types';
import { Weapon, type Theatre, type Victim } from './weapon';

const SHEET = '/arcade/gnashers.webp';
/** Seconds it stares before firing, then sweeps, then lingers. */
const CHARGE = 0.38;
const SWEEP = 0.62;
const LIFE = 1.6;
const NEAR = 130;
const WAIST = -62;

/** The top or bottom half of a picture. */
function half(texture: Texture, top: boolean) {
  const { x, y, width, height } = texture.frame;
  const cut = Math.round(height / 2);
  return new Texture({
    source: texture.source,
    frame: top
      ? new Rectangle(x, y, width, cut)
      : new Rectangle(x, y + cut, width, height - cut),
  });
}

/** Evil eye: a very large eyeball draws a line through everyone's waist. */
export class Laser extends Weapon {
  private readonly eye: Sprite;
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
    this.eye = new Sprite(on.art.frame(SHEET, 70, 260, 372, 248));
    this.eye.anchor.set(0.5);
    this.eye.position.set(side * 120, -Math.min(280, this.sky * 0.76));
    this.view.addChild(this.ray.view, this.eye);
    on.sound.play('organ-windup', 0.8, 1.6, 2);
  }

  /** How far down the lane the beam has cut at a weapon age. */
  private cut(age: number) {
    const k = Math.max(0, Math.min(1, (age - CHARGE) / SWEEP));
    return NEAR + (this.far - NEAR) * k;
  }

  reach(x: number) {
    const k = (Math.abs(x) - NEAR) / (this.far - NEAR);
    return CHARGE + Math.max(0, Math.min(1, k)) * SWEEP;
  }

  /** The top half leaves; the legs stay where they were standing. */
  override finish(victim: Victim) {
    const { gore, arena, sound, roll } = this.on;
    const texture = victim.sprite.texture;
    const flip = victim.sprite.scale.x < 0 ? -1 : 1;
    gore.corpse(
      {
        texture: half(texture, true),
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
      half(texture, false),
      victim.x,
      victim.w,
      victim.h / 2,
    );
    legs.scale.x *= flip;
    gore.spray(victim.x, WAIST, victim.blood, 22, 0, 1.2);
    gore.spray(victim.x, WAIST, 0xffb020, 8, this.side, 0.9);
    gore.stain(victim.x, 6 + roll() * 20, victim.blood, 1.2);
    arena.crowd.splash(victim.x, victim.blood, 0.45);
    sound.play('retina-zap', 0.8, 0.8 + roll() * 0.5, 2);
  }

  private fire() {
    this.firing = true;
    const { sound, grade, stage } = this.on;
    sound.play('retina-zap', 1, 0.6, 3);
    sound.play('lovelight', 0.7, 1.4, 2);
    grade.flash(0.5);
    grade.impact(0.05);
    stage.shake(0.6);
  }

  step(dt: number) {
    const open = Math.min(1, this.age / 0.18);
    const leave = Math.max(0, (this.age - (LIFE - 0.25)) / 0.25);
    const stare = Math.max(0, 1 - Math.abs(this.age - CHARGE) / CHARGE);
    const wide = 330 * (1 + stare * 0.25) * (1 - leave);
    this.eye.setSize(wide, wide * 0.667 * open);
    this.eye.rotation = this.side * 0.2;
    if (this.age >= CHARGE && !this.firing) this.fire();
    const live = this.firing && this.age < CHARGE + SWEEP + 0.12;
    const far = this.side * this.cut(this.age);
    this.ray.draw(
      { x: this.eye.x + this.side * 30, y: this.eye.y + 30 },
      { x: far, y: WAIST },
      live ? 120 : 0,
      this.age,
      live ? 1 : 0,
      2,
      1,
    );
    const glow = Math.max(0, 1 - (this.age - CHARGE) / (LIFE - CHARGE));
    this.scar
      .clear()
      .moveTo(this.side * NEAR, 10)
      .lineTo(far, 10)
      .stroke({ color: 0xff7a1a, width: 12, alpha: 0.5 * glow })
      .moveTo(this.side * NEAR, 10)
      .lineTo(far, 10)
      .stroke({ color: 0xfff2a8, width: 4, alpha: 0.8 * glow });
    if (live) {
      this.on.stage.shake(dt * 2.6);
      this.on.grade.heat(0.5);
    }
    return this.age < LIFE;
  }

  override dispose() {
    this.scar.destroy();
    super.dispose();
  }
}
