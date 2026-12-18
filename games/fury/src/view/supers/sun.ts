import { Graphics } from 'pixi.js';
import type { Side } from '../../sim/types/types';
import { SunDisc } from '../shaders/sun';
import { Weapon, type Theatre, type Victim } from './weapon';

const LIFE = 1.8;
const BONES = '/art/sprites/bonepile.webp';
const ASH = 0x2a2622;

/** White, through orange, to charcoal as `k` runs 0..1. */
function cooked(k: number) {
  const red = Math.round(255 * (1 - Math.max(0, k - 0.45) * 1.6));
  const green = Math.round(255 * Math.max(0.08, 1 - k * 1.5));
  const blue = Math.round(255 * Math.max(0.06, 1 - k * 2.6));
  return (Math.max(24, red) << 16) | (green << 8) | blue;
}

/** The sun: it comes down in person and roasts one side to charcoal. */
export class Sun extends Weapon {
  private readonly disc = new SunDisc();
  private readonly glow = new Graphics();

  constructor(on: Theatre, side: Side) {
    super(on, side);
    this.glow.blendMode = 'add';
    this.view.addChild(this.glow, this.disc.view);
    on.sound.play('gore-ignite', 1, 0.8, 3);
    on.sound.play('nuclear', 0.5, 1.5, 2);
  }

  reach(x: number) {
    return 0.6 + Math.abs(x) / 2400;
  }

  override doom(victim: Victim, k: number) {
    victim.sprite.tint = cooked(k);
    victim.sprite.x = victim.x + Math.sin(this.age * 60 + victim.index) * 3 * k;
    if (this.on.roll() < 0.25)
      this.on.gore.spray(
        victim.x,
        victim.y - victim.h * 0.4,
        0x55504a,
        1,
        0,
        0.3,
      );
  }

  override finish(victim: Victim) {
    const { gore, arena, art, sound, roll } = this.on;
    gore.spray(victim.x, victim.y, ASH, 24, 0, 0.5);
    gore.spray(victim.x, victim.y, 0xff7a1a, 8, 0, 0.7);
    gore.stain(victim.x, 8 + roll() * 16, ASH, 1.1);
    arena.leave(art.get(BONES), victim.x, 66, 48).tint = 0x9a8f86;
    arena.crowd.splash(victim.x, ASH, 0.45);
    sound.play('bone-pop', 0.8, 0.8 + roll() * 0.5, 1);
  }

  step(dt: number) {
    const arrive = Math.min(1, this.age / 0.4);
    const leave = Math.max(0, (this.age - (LIFE - 0.35)) / 0.35);
    const settle = 1 - (1 - arrive) * (1 - arrive);
    const power = Math.min(1, arrive * 1.5) * (1 - leave);
    const size =
      460 * (0.6 + 0.4 * settle) * (1 + Math.sin(this.age * 17) * 0.03);
    this.disc.view.setSize(size, size);
    const high = Math.max(230, Math.min(330, this.sky * 0.68));
    this.disc.view.position.set(
      this.side * Math.min(370, this.span * 0.68),
      -high - 700 * (1 - settle) - 900 * leave * leave,
    );
    this.disc.update(this.age, 1);
    this.glow
      .clear()
      .ellipse(this.side * 400, 6, 420, 26)
      .fill({ color: 0xff7a1a, alpha: 0.4 * power })
      .ellipse(this.side * 400, -160, 300, 240)
      .fill({ color: 0xffd060, alpha: 0.12 * power });
    this.on.grade.heat(power);
    this.on.stage.shake(dt * 1.6 * power);
    return this.age < LIFE;
  }
}
