import { Sprite } from 'pixi.js';
import type { Side } from '../../sim/types/types';
import { stained } from '../arena/litter';
import { Weapon, type Theatre, type Victim } from './weapon';

/** Units per second the machine drives once it has landed. */
const SPEED = 660;
/** Seconds it takes to fall out of the sky. */
const DROP = 0.2;
/** Distance from the pony at which it lands. */
const START = 140;
const HAY = '/art/sprites/hay.webp';

/** The woodchipper: lands beside the pony and eats its way down the lane. */
export class Chipper extends Weapon {
  private readonly machine: Sprite;
  private landed = false;
  private fed = 0;

  constructor(on: Theatre, side: Side) {
    super(on, side);
    this.machine = new Sprite(on.art.actor('baler'));
    this.machine.anchor.set(0.5, 1);
    const scale = 250 / Math.max(1, this.machine.texture.height);
    this.machine.scale.set(side === 1 ? -scale : scale, scale);
    this.view.addChild(this.machine);
    on.sound.play('baler', 1, 1, 3);
  }

  private x() {
    return this.side * (START + Math.max(0, this.age - DROP) * SPEED);
  }

  reach(x: number) {
    return DROP + Math.max(0, Math.abs(x) - START) / SPEED;
  }

  private land() {
    this.landed = true;
    const { stage, gore, sound, grade } = this.on;
    stage.shake(0.7);
    grade.lunge(0.05);
    gore.spray(this.x(), 0, 0xd8b98a, 18, 0, 0.6);
    sound.play('metalcrash', 0.9, 0.8, 3);
  }

  step(dt: number) {
    const fall = Math.min(1, this.age / DROP);
    if (fall >= 1 && !this.landed) this.land();
    const rumble = this.landed ? Math.sin(this.age * 90) * 4 : 0;
    this.machine.position.set(this.x(), -760 * (1 - fall * fall) + rumble + 8);
    this.machine.rotation = this.landed ? Math.sin(this.age * 60) * 0.03 : 0;
    if (this.landed) this.on.stage.shake(dt * 2.4);
    return Math.abs(this.x()) < 1500;
  }

  override doom(victim: Victim, k: number) {
    const pull = Math.max(0, k - 0.65) / 0.35;
    const shiver = Math.sin(this.age * 70 + victim.index) * 3;
    victim.sprite.x = victim.x + (this.x() - victim.x) * pull * 0.5 + shiver;
    victim.sprite.rotation = -this.side * pull * 0.7;
  }

  override finish(victim: Victim) {
    const { gore, arena, sound, stage, art, roll } = this.on;
    const back = -this.side;
    const chute = this.x() + back * 70;
    this.fed += 1;
    gore.spray(chute, -235, victim.blood, 44, back, 1.5);
    gore.giblets(chute, -220, victim.blood, 4, back);
    gore.stain(victim.x, 8 + roll() * 18, victim.blood, 1.4);
    arena.crowd.splash(victim.x, victim.blood, 0.5);
    arena.crowd.splash(victim.x + back * 320, victim.blood, 0.4);
    const bale = arena.leave(art.get(HAY), victim.x, 78, 56);
    bale.tint = stained(victim.blood, 0.7);
    sound.play(
      this.fed % 2 === 0 ? 'wet-baler' : 'squish',
      0.9,
      0.8 + roll() * 0.5,
      2,
    );
    stage.shake(0.3);
  }
}
