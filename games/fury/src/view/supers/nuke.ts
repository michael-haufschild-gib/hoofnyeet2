import { Sprite } from 'pixi.js';
import type { Side } from '../../sim/types/types';
import { unitAt, Weapon, type Theatre, type Victim } from './weapon';

const LIFE = 2.6;
const BONES = '/art/sprites/bonepile.webp';
const ASH = 0x2a2622;
/** Weapon ages at which the follow-up shockwaves leave ground zero. */
const AFTERSHOCKS = [0.25, 0.55];

/** The nuclear option: both sides, the scenery, the crowd and the screen. */
export class Nuke extends Weapon {
  private readonly cloud: Sprite;
  private rung = 0;

  constructor(on: Theatre, side: Side) {
    super(on, side);
    this.cloud = new Sprite(on.art.common('carnage/nuclear-cloud'));
    this.cloud.anchor.set(0.5, 1);
    on.stage.decor.addChild(this.cloud);
    const lodger = '/arcade/lodger-' + Math.floor(on.roll() * 4) + '.webp';
    const zero = unitAt(on, 0, -120);
    on.rupture.fire(on.art.get(lodger), zero.x, zero.y);
    on.grade.flash(1);
    on.grade.impact(0.1);
    on.grade.shock(zero.x, zero.y, 2);
    on.stage.shake(1);
    on.stage.zoomPunch(0.12);
    for (const x of on.arena.props.smash(0, 3000, 0))
      on.gore.spray(x, -50, 0xc9a26a, 8, 0);
    on.arena.crowd.flatten();
    on.sound.play('nuclear', 1, 1, 3);
    on.sound.play('explosion', 1, 0.6, 3);
    on.sound.duck();
  }

  reach(x: number) {
    return 0.1 + Math.abs(x) / 1700;
  }

  override doom(victim: Victim) {
    const dark = Math.floor(this.age * 30) % 2 === 0;
    victim.sprite.tint = dark ? 0x000000 : 0xffffff;
  }

  override finish(victim: Victim) {
    const { gore, arena, art, roll } = this.on;
    const away = Math.sign(victim.x) || 1;
    gore.spray(victim.x, victim.y, ASH, 18, away, 0.9);
    gore.spray(victim.x, victim.y, victim.blood, 12, away, 1.2);
    gore.stain(victim.x, 8 + roll() * 16, victim.blood, 1.2);
    arena.leave(art.get(BONES), victim.x, 66, 48);
    arena.crowd.splash(victim.x, victim.blood, 0.6);
  }

  step(dt: number) {
    const grow = 1 - Math.exp(-this.age * 3.2);
    const tall = 160 + 560 * grow;
    const fade = Math.min(1, Math.max(0, (LIFE - this.age) / 0.6));
    this.cloud.setSize((tall * 533) / 640, tall);
    this.cloud.position.set(Math.sin(this.age * 50) * 3, -2);
    this.cloud.alpha = fade;
    const fury = Math.max(0, 1 - this.age / 1.3);
    this.on.stage.shake(dt * 3.2 * fury);
    this.on.grade.heat(fury * 0.8);
    const due = AFTERSHOCKS[this.rung];
    if (due !== undefined && this.age >= due) {
      this.rung += 1;
      const zero = unitAt(this.on, 0, -120);
      this.on.grade.shock(zero.x, zero.y, 1.4);
    }
    return this.age < LIFE;
  }

  override dispose() {
    this.cloud.destroy();
    super.dispose();
  }
}
