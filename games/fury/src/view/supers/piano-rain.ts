import { Sprite } from 'pixi.js';
import type { Side } from '../../sim/types/types';
import { stained } from '../arena/litter';
import { Weapon, type Theatre, type Victim } from './weapon';

const LIFE = 1.7;
/** Seconds a piano takes to arrive once it is over its target. */
const FALL = 0.42;
/** Seconds between the pianos nobody asked for. */
const STRAY = 0.16;
const WIDE = 150;
const TALL = 174;

interface Stray {
  sprite: Sprite;
  x: number;
  age: number;
}

/** Piano rain: one upright per victim, and a few extra for the neighbours. */
export class PianoRain extends Weapon {
  private readonly held = new Map<number, Sprite>();
  private readonly strays: Stray[] = [];
  private due = 0.1;

  constructor(on: Theatre, side: Side) {
    super(on, side);
    on.sound.play('wind', 0.9, 1.2, 2);
    on.sound.play('contralto', 0.6, 1, 1);
  }

  private piano(x: number) {
    const sprite = new Sprite(this.on.art.actor('piano'));
    sprite.anchor.set(0.5, 1);
    sprite.setSize(WIDE, TALL);
    sprite.x = x;
    this.view.addChild(sprite);
    return sprite;
  }

  reach(_x: number, index: number) {
    return 0.4 + index * 0.1;
  }

  override doom(victim: Victim, k: number) {
    const piano =
      this.held.get(victim.index) ?? this.piano(victim.x + this.side * 8);
    this.held.set(victim.index, piano);
    piano.y = victim.y + victim.h / 2 - 1000 * (1 - k * k);
    piano.rotation = (1 - k) * (victim.index % 2 === 0 ? 0.9 : -0.9);
    victim.sprite.x = victim.x + Math.sin(this.age * 70 + victim.index) * 3;
  }

  private wreck(x: number, blood: number) {
    const { arena, art, sound, stage, gore, roll } = this.on;
    const wreck = arena.leave(art.actor('piano'), x, WIDE, TALL * 0.8);
    wreck.rotation = (roll() - 0.5) * 0.5;
    wreck.tint = stained(blood, 0.35);
    gore.spray(x, -30, 0x3a2a22, 10, 0, 0.9);
    sound.play('piano', 0.9, 0.7 + roll() * 0.7, 2);
    sound.play('woodbreak', 0.6, 0.8 + roll() * 0.4, 1);
    stage.shake(0.5);
  }

  override finish(victim: Victim) {
    const { gore, arena, roll } = this.on;
    this.held.get(victim.index)?.destroy();
    this.held.delete(victim.index);
    gore.spray(victim.x, -14, victim.blood, 30, 0, 1.3);
    gore.giblets(victim.x, -20, victim.blood, 3, this.side);
    gore.stain(victim.x, 6 + roll() * 20, victim.blood, 1.6);
    arena.crowd.splash(victim.x, victim.blood, 0.5);
    this.wreck(victim.x, victim.blood);
  }

  private land(stray: Stray) {
    const { arena, gore } = this.on;
    stray.sprite.destroy();
    this.wreck(stray.x, 0xffffff);
    arena.crowd.knock(stray.x, this.side);
    for (const hit of arena.props.smash(stray.x, 120, this.side))
      gore.spray(hit, -50, 0xc9a26a, 8, this.side);
  }

  step(dt: number) {
    if (this.age >= this.due && this.age < LIFE - FALL) {
      this.due += STRAY;
      const x = this.side * (170 + this.on.roll() * this.span * 1.2);
      this.strays.push({ sprite: this.piano(x), x, age: 0 });
    }
    for (let i = this.strays.length - 1; i >= 0; i -= 1) {
      const stray = this.strays[i];
      if (!stray) continue;
      stray.age += dt;
      const k = Math.min(1, stray.age / FALL);
      stray.sprite.y = 8 - 1000 * (1 - k * k);
      stray.sprite.rotation = (1 - k) * (i % 2 === 0 ? -0.8 : 0.8);
      if (k < 1) continue;
      this.land(stray);
      this.strays.splice(i, 1);
    }
    return this.age < LIFE || this.strays.length > 0;
  }
}
