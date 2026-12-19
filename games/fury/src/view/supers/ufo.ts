import { Graphics, Sprite } from 'pixi.js';
import type { Side } from '../../sim/types/types';
import { stained } from '../arena/litter';
import { Weapon, type Theatre, type Victim } from './weapon';

/** Seconds it hoovers the lane, then hangs about, then leaves. */
const SWEEP = 1.05;
const DUMP = 1.35;
const LIFE = 2.1;
const NEAR = 150;
const JAM = '/art/sprites/jam.webp';

interface Jar {
  sprite: Sprite;
  x: number;
  vy: number;
  blood: number;
}

/** Abduction: a saucer hoovers up one lane and returns it as preserves. */
export class Ufo extends Weapon {
  private readonly saucer: Sprite;
  private readonly beam = new Graphics({ visible: false })
    .poly([-34, 0, 34, 0, 130, 1, -130, 1])
    .fill({ color: 0x7dffb0, alpha: 0.32 })
    .poly([-14, 0, 14, 0, 60, 1, -60, 1])
    .fill({ color: 0xeafff2, alpha: 0.3 });
  private readonly pool = new Graphics({ visible: false })
    .ellipse(0, 12, 136, 20)
    .fill({ color: 0x7dffb0, alpha: 0.45 });
  private readonly taken: number[] = [];
  private readonly jars: Jar[] = [];
  private dumped = false;
  /** How far down the lane it flies, and how high. */
  private readonly far: number;
  private readonly hover: number;

  constructor(on: Theatre, side: Side) {
    super(on, side);
    this.far = Math.max(360, this.span * 1.25);
    this.hover = -Math.min(300, this.sky * 0.78);
    this.beam.blendMode = 'add';
    this.pool.blendMode = 'add';
    this.saucer = new Sprite(on.art.actor('ufo'));
    this.saucer.anchor.set(0.5);
    this.saucer.setSize(250, 236);
    if (side === -1) this.saucer.scale.x *= -1;
    this.view.addChild(this.beam, this.pool, this.saucer);
    on.cues.play('ufo');
  }

  /** Where the saucer is over the lane at a weapon age. */
  private over(age: number) {
    const k = Math.max(0, Math.min(1, (age - 0.2) / SWEEP));
    return this.side * (NEAR + (this.far - NEAR) * k);
  }

  reach(x: number) {
    const k = (Math.abs(x) - NEAR) / (this.far - NEAR);
    return 0.2 + Math.max(0, Math.min(1, k)) * SWEEP + 0.28;
  }

  override doom(victim: Victim, k: number) {
    const lift = Math.max(0, (k - 0.35) / 0.65);
    const rise = lift * lift;
    victim.sprite.position.set(
      victim.x + (this.saucer.x - victim.x) * rise,
      victim.y + (this.hover + 60 - victim.y) * rise,
    );
    victim.sprite.rotation = rise * 5 * this.side;
    const shrink = 1 - rise * 0.75;
    victim.sprite.scale.set(victim.sx * shrink, victim.sy * shrink);
    victim.sprite.tint = stained(0x7dffb0, rise * 0.6);
  }

  override finish(victim: Victim) {
    const { gore, cues, roll } = this.on;
    this.taken.push(victim.blood);
    gore.spray(this.saucer.x, this.hover + 60, 0x7dffb0, 5, 0, 0.4);
    if (this.taken.length % 3 === 1) cues.play('ufo-suck', roll());
  }

  /** Everything it took comes back out of the hatch as jam. */
  private dump() {
    this.dumped = true;
    const { art, cues, roll } = this.on;
    if (this.taken.length === 0) return;
    cues.play('ufo-sneeze');
    for (const [index, blood] of this.taken.slice(0, 12).entries()) {
      const sprite = new Sprite(art.get(JAM));
      sprite.anchor.set(0.5);
      sprite.setSize(96, 65);
      sprite.tint = stained(blood, 0.75);
      sprite.position.set(this.saucer.x, this.hover + 70);
      this.view.addChild(sprite);
      const x = this.side * (this.far - 40 - index * 46 - roll() * 30);
      this.jars.push({ sprite, x, vy: -200 - roll() * 300, blood });
    }
  }

  private pour(dt: number) {
    const { arena, art, gore, cues, roll } = this.on;
    for (let i = this.jars.length - 1; i >= 0; i -= 1) {
      const jar = this.jars[i];
      if (!jar) continue;
      jar.vy += 3200 * dt;
      jar.sprite.y += jar.vy * dt;
      jar.sprite.x += (jar.x - jar.sprite.x) * Math.min(1, dt * 7);
      jar.sprite.rotation += dt * 9;
      if (jar.sprite.y < 0) continue;
      arena.leave(art.get(JAM), jar.x, 110, 74).tint = stained(jar.blood, 0.75);
      gore.spray(jar.x, -8, jar.blood, 16, 0, 1);
      arena.crowd.splash(jar.x, jar.blood, 0.4);
      cues.play('ufo-squish', roll());
      jar.sprite.destroy();
      this.jars.splice(i, 1);
    }
  }

  step(dt: number) {
    const enter = Math.min(1, this.age / 0.2);
    const leave = Math.max(0, (this.age - (LIFE - 0.3)) / 0.3);
    const bob = Math.sin(this.age * 9) * 10;
    this.saucer.position.set(
      this.over(this.age) + this.side * leave * leave * 900,
      this.hover - 500 * (1 - enter) + bob - leave * leave * 500,
    );
    this.saucer.rotation = Math.sin(this.age * 6) * 0.08;
    const lit = this.age < DUMP && enter > 0;
    this.beam.visible = this.pool.visible = lit;
    if (lit) {
      // Stretch the cone from the bobbing hatch to the sill. The pool stays flat.
      this.beam.position.set(this.saucer.x, this.saucer.y + 70);
      this.beam.scale.y = 14 - this.beam.y;
      this.pool.x = this.saucer.x;
      this.beam.alpha = this.pool.alpha = enter;
    }
    if (this.age >= DUMP && !this.dumped) this.dump();
    this.pour(dt);
    return this.age < LIFE || this.jars.length > 0;
  }
}
