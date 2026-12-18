import { Sprite } from 'pixi.js';
import type { Side } from '../../sim/types/types';
import { stained } from '../arena/litter';
import { unitAt, Weapon, type Theatre, type Victim } from './weapon';

/** Where it comes down, as shares of the visible lane. */
const STRIDE = [0.42, 0.78, 1.14, 1.6];
/** Seconds before the first stomp, and between stomps. */
const FIRST = 0.24;
const HOP = 0.3;
const SIZE = 330;

/** The boot: something enormous marches down the lane in the local footwear. */
export class Boot extends Weapon {
  private readonly boot: Sprite;
  private landed = 0;
  /** Distances from the pony at which it comes down. */
  private readonly stomps: number[];

  constructor(on: Theatre, side: Side) {
    super(on, side);
    this.stomps = STRIDE.map((k) => Math.max(150, k * this.span));
    this.boot = new Sprite(
      on.art.get('/arcade/stomp-' + on.arena.realm + '.webp'),
    );
    this.boot.anchor.set(0.5, 0.94);
    this.boot.setSize(SIZE, SIZE);
    if (side === -1) this.boot.scale.x *= -1;
    this.view.addChild(this.boot);
    on.sound.play('wind', 0.8, 0.7, 2);
  }

  private stomp(x: number) {
    const index = this.stomps.findIndex((at) => Math.abs(x) <= at + 90);
    return index < 0 ? this.stomps.length - 1 : index;
  }

  reach(x: number) {
    return FIRST + this.stomp(x) * HOP;
  }

  private slam(x: number) {
    const { stage, grade, gore, arena, sound } = this.on;
    const at = unitAt(this.on, x, 0);
    grade.shock(at.x, at.y, 1.5);
    grade.impact(0.045);
    stage.shake(0.9);
    stage.zoomPunch(0.05);
    gore.spray(x, -6, 0xcdb48c, 16, 0, 0.8);
    for (const hit of arena.props.smash(x, 150, this.side))
      gore.spray(hit, -50, 0xc9a26a, 8, this.side);
    arena.crowd.cheer(x);
    arena.crowd.knock(x + this.side * 60, this.side);
    sound.play('kick', 1, 0.45, 3);
    sound.play('explosion', 0.55, 1.5, 2);
  }

  step() {
    const t = (this.age - FIRST) / HOP;
    const first = this.stomps[0] ?? 170;
    if (t < 0) {
      const k = this.age / FIRST;
      this.boot.position.set(this.side * first, -1000 * (1 - k * k));
      return true;
    }
    const last = this.stomps.length - 1;
    const index = Math.min(last, Math.floor(t));
    const from = this.side * (this.stomps[index] ?? first);
    if (index >= this.landed) {
      this.landed = index + 1;
      this.slam(from);
    }
    const f = t - index;
    if (index === last) {
      this.boot.position.set(from, -1500 * f * f);
      return f < 1;
    }
    const to = this.side * (this.stomps[index + 1] ?? first);
    const glide = f * f * (3 - 2 * f);
    this.boot.position.set(
      from + (to - from) * glide,
      -310 * Math.sin(f * Math.PI),
    );
    this.boot.rotation = this.side * Math.sin(f * Math.PI) * -0.25;
    return true;
  }

  override doom(victim: Victim, k: number) {
    const cower = 1 - 0.25 * k;
    victim.sprite.height = victim.h * cower;
    victim.sprite.y = victim.y + (victim.h * (1 - cower)) / 2;
    victim.sprite.x = victim.x + Math.sin(this.age * 70 + victim.index) * 3;
  }

  /** Leaves them on the track as a pancake. */
  override finish(victim: Victim) {
    const { gore, arena, sound, roll } = this.on;
    gore.spray(victim.x, -12, victim.blood, 30, 0, 1.3);
    gore.giblets(victim.x, -20, victim.blood, 3, this.side);
    gore.stain(victim.x, 6 + roll() * 20, victim.blood, 1.8);
    arena.crowd.splash(victim.x, victim.blood, 0.5);
    const flat = arena.leave(
      victim.sprite.texture,
      victim.x,
      victim.w * 1.8,
      Math.max(12, victim.h * 0.13),
    );
    flat.tint = stained(victim.blood, 0.45);
    sound.play('squish', 0.9, 0.6 + roll() * 0.3, 2);
  }
}
