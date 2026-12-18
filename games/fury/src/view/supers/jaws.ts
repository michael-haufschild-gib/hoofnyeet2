import { Sprite } from 'pixi.js';
import type { Side } from '../../sim/types/types';
import { Weapon, type Theatre, type Victim } from './weapon';

const SHEET = '/arcade/gnashers.webp';
/** Weapon ages at which the dentures meet. */
const CHOMPS = [0.42, 0.74, 1.06];
const LIFE = 1.55;
/** Distance from the pony at which the mouth begins. */
const NEAR = 95;
/** Height above the track at which the plates meet. */
const BITE = -96;

/** How far shut the mouth is at an age: 0 gaping, 1 clenched. */
function clench(age: number) {
  let shut = 0;
  for (const at of CHOMPS) {
    const closing = (age - (at - 0.11)) / 0.11;
    const opening = 1 - (age - at) / 0.17;
    shut = Math.max(shut, Math.min(closing, opening));
  }
  return Math.max(0, Math.min(1, shut));
}

/** Dental plan: a set of dentures the size of a bus chews one lane. */
export class Jaws extends Weapon {
  private readonly upper: Sprite;
  private readonly lower: Sprite;
  private readonly tongue: Sprite;
  private bitten = 0;
  /** Distance from the pony of the middle of the mouth, and its width. */
  private readonly middle: number;
  private readonly wide: number;

  constructor(on: Theatre, side: Side) {
    super(on, side);
    this.wide = Math.min(520, this.span * 1.5 - NEAR);
    this.middle = NEAR + this.wide / 2;
    this.tongue = new Sprite(on.art.frame(SHEET, 21, 206, 469, 46));
    this.upper = new Sprite(on.art.frame(SHEET, 21, 4, 469, 115));
    this.lower = new Sprite(on.art.frame(SHEET, 21, 123, 469, 79));
    this.upper.anchor.set(0.5, 1);
    this.lower.anchor.set(0.5, 0);
    this.tongue.anchor.set(0.5, 1);
    for (const plate of [this.tongue, this.upper, this.lower]) {
      plate.scale.set(this.wide / 469);
      plate.x = side * this.middle;
    }
    on.stage.decor.addChild(this.tongue);
    this.view.addChild(this.upper, this.lower);
    on.sound.play('organ-windup', 0.8, 1.3, 2);
  }

  reach(_x: number, index: number) {
    return CHOMPS[index % CHOMPS.length] ?? 0.42;
  }

  private chomp() {
    const { stage, grade, sound, gore, roll } = this.on;
    this.bitten += 1;
    stage.shake(0.8);
    grade.impact(0.04);
    grade.lunge(0.04);
    sound.play('teethchomp', 1, 0.8 + roll() * 0.3, 3);
    for (let i = 0; i < 5; i += 1) {
      const x = this.side * (NEAR + (this.wide * (i + 0.5)) / 5);
      gore.spray(x, BITE, 0xfff4dc, 3, 0, 0.7);
    }
  }

  step(dt: number) {
    const enter = Math.min(1, this.age / 0.22);
    const leave = Math.max(0, (this.age - (LIFE - 0.3)) / 0.3);
    const away = (1 - enter * enter + leave * leave) * 620;
    const shut = clench(this.age);
    this.upper.y = BITE - (1 - shut) * 330 - away;
    this.lower.y = BITE + (1 - shut) * 86 + away;
    this.tongue.y = 26 + away;
    this.tongue.alpha = enter * (1 - leave);
    const due = CHOMPS[this.bitten];
    if (due !== undefined && this.age >= due) this.chomp();
    if (shut > 0.2) this.on.stage.shake(dt * 2);
    return this.age < LIFE;
  }

  override finish(victim: Victim) {
    const { gore, arena, sound, roll } = this.on;
    gore.spray(victim.x, BITE, victim.blood, 34, 0, 1.5);
    gore.giblets(victim.x, BITE, victim.blood, 4, -this.side);
    gore.stain(victim.x, 6 + roll() * 20, victim.blood, 1.4);
    arena.crowd.splash(victim.x, victim.blood, 0.55);
    if (roll() < 0.5) sound.play('tooth-plink', 0.7, 0.8 + roll() * 0.6, 1);
  }

  override dispose() {
    this.tongue.destroy();
    if (this.bitten > 0) this.on.sound.play('monster-belch', 0.9, 1.2, 2);
    super.dispose();
  }
}
