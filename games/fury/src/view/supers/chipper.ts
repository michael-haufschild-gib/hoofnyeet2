import { ease } from '../../../../../packages/core/src/index';
import {
  CHIPPER,
  chipperBite,
  HAY_FLIGHT,
  SWEEP_TIME,
} from '../../sim/combat/supers';
import type { FuryState, Side } from '../../sim/types/types';
import { stained } from '../arena/litter';
import { Harvester } from './harvester';
import { Straw } from './straw';
import { Weapon, type Theatre, type Victim } from './weapon';

const HAY = '/art/sprites/hay.webp';

/** The woodchipper lands beside the pony and eats its way down the lane. */
export class Chipper extends Weapon {
  private readonly machine: Harvester;
  readonly straw = new Straw(this.view);
  private landed = false;
  private rolling = false;
  private rubber = false;
  private fed = 0;

  constructor(on: Theatre, side: Side) {
    super(on, side);
    this.machine = new Harvester(on.art, side);
    this.view.zIndex = 4;
    this.view.addChild(this.machine.view);
    on.cues.play('chipper');
  }

  reach(x: number) {
    return chipperBite(x);
  }

  /** A later arrival gets its own chew and ejection time, even on a low frame rate. */
  meal(s: FuryState, uid: number, at: number) {
    if (s.meter.sweep.rubberHay) {
      for (const m of s.missiles) {
        if (m.uid === uid && m.rollAt !== undefined)
          at = m.rollAt - HAY_FLIGHT - s.meter.sweep.until + SWEEP_TIME;
      }
    }
    this.machine.swallow(at);
    return at;
  }

  private land() {
    this.landed = true;
    const { stage, gore, cues, ink } = this.on;
    stage.shake(0.7);
    ink.lunge(0.05);
    gore.spray(this.machine.view.x, 0, 0xd8b98a, 18, 0, 0.6);
    cues.play('chipper-land');
  }

  /** Resolve both slots before the teeth grab a victim or a bale leaves the shoulder. */
  drive(s: FuryState | undefined) {
    if (s) {
      this.age = Math.max(0, s.time - s.meter.sweep.until + SWEEP_TIME);
      this.rubber = s.meter.sweep.rubberHay === true;
    }
    this.machine.drive(this.age, this.span);
    if (this.age >= CHIPPER.drop && !this.landed) this.land();
    if (s && this.rubber)
      this.rolling = this.straw.step(this.on, this.machine, s);
  }

  step(dt: number) {
    if (this.landed && this.machine.view.visible) this.on.stage.shake(dt * 1.8);
    return this.age < SWEEP_TIME + 0.1 || this.rolling;
  }

  override doom(victim: Victim, k: number) {
    const pull = ease.smoothstep((k - 0.48) / 0.52);
    const nip = ease.inQuad(pull);
    const shiver = Math.sin(this.age * 62 + victim.index) * 3 * (1 - nip);
    const { sprite, x, y } = victim;
    const grabX = this.machine.nipX + this.side * 22 * (1 - pull);
    const grabY = Math.max(this.machine.nipY, y - 132);
    sprite.x = x + (grabX - x) * pull + shiver;
    sprite.y = y + (grabY - y) * nip - 16 * pull * (1 - nip);
    sprite.scale.set(
      victim.sx * (1 - 0.73 * nip),
      victim.sy * (1 + 0.26 * pull - 0.75 * nip),
    );
    sprite.rotation = victim.startAngle * (1 - pull) - this.side * pull * 0.93;
    if (pull > 0.1) sprite.zIndex = 4.5;
  }

  override finish(victim: Victim) {
    const { gore, arena, cues, stage, art, roll } = this.on;
    const { spoutX, spoutY, nipX, nipY } = this.machine;
    const back = -this.side;
    this.fed += 1;
    gore.spray(nipX, nipY, victim.blood, 14, this.side, 0.69);
    gore.spray(spoutX, spoutY, victim.blood, 28, back, 1.33);
    gore.giblets(spoutX, spoutY, victim.blood, 4, back);
    gore.stain(victim.x, 8 + roll() * 18, victim.blood, 1.4);
    arena.crowd.splash(victim.x, victim.blood, 0.5);
    arena.crowd.splash(victim.x + back * 320, victim.blood, 0.4);
    if (!this.straw.board(victim)) {
      const bale = arena.leave(art.get(HAY), victim.x, 78, 56);
      bale.tint = stained(victim.blood, 0.7);
    }
    cues.play(this.fed % 2 === 0 ? 'chipper-wet' : 'chipper-squish', roll());
    stage.shake(0.3);
  }
}
