import type {
  FuryEvent,
  FuryState,
  Side,
  SuperId,
} from '../../sim/types/types';
import { flungActor, type Remains } from '../players/fall';
import { Boot } from './boot';
import { Chipper } from './chipper';
import { Jaws } from './jaws';
import { Laser } from './laser';
import { Nuke } from './nuke';
import { PianoRain } from './piano-rain';
import { Sun } from './sun';
import { Ufo } from './ufo';
import { Vortex } from './vortex';
import type { Theatre, Victim, Weapon } from './weapon';

type Forge = new (on: Theatre, side: Side) => Weapon;

/** The class that stages each super. */
const ARMOURY: Record<SuperId, Forge> = {
  chipper: Chipper,
  vortex: Vortex,
  sun: Sun,
  nuke: Nuke,
  boot: Boot,
  jaws: Jaws,
  piano: PianoRain,
  ufo: Ufo,
  laser: Laser,
};

/**
 * Stages the supers. The simulation kills a lane in one step; this keeps the
 * bodies standing until the weapon has visibly reached each of them.
 */
export class SuperShow {
  private readonly on: Theatre;
  private readonly victims: Victim[] = [];
  private weapon: Weapon | null = null;
  private running = false;
  private fed = 0;

  constructor(on: Theatre) {
    this.on = on;
  }

  /** Hold the payout while its part of the sky is inside the event horizon. */
  get swallowed() {
    return this.weapon instanceof Vortex ? this.weapon.swallowed : 0;
  }

  /** Puts a weapon on stage, clearing away the one before it. */
  fire(id: SuperId, side: Side) {
    this.clear();
    this.weapon = new ARMOURY[id](this.on, side);
    this.running = true;
    this.fed = 0;
  }

  /**
   * Hands over an attacker the super killed. Returns false when no weapon is
   * on stage, so the caller stages the death itself.
   */
  feed(remains: Remains, s: FuryState, uid: number, x: number) {
    const weapon = this.weapon;
    if (!weapon) return false;
    const sprite = flungActor(remains);
    sprite.zIndex = -2;
    this.on.stage.actors.addChild(sprite);
    const d = weapon instanceof Chipper ? x : remains.x;
    const at = Math.max(weapon.age + 0.06, weapon.reach(d, this.fed));
    this.victims.push({
      uid,
      sprite,
      player: remains.player,
      texture: remains.texture,
      sx: sprite.scale.x,
      sy: sprite.scale.y,
      startAngle: sprite.rotation,
      x: remains.x,
      y: remains.y,
      w: remains.width,
      h: remains.height,
      blood: remains.blood,
      from: weapon.age,
      at: weapon instanceof Chipper ? weapon.meal(s, uid, at) : at,
      index: this.fed,
    });
    this.fed += 1;
    return true;
  }

  private settle(weapon: Weapon) {
    for (let i = this.victims.length - 1; i >= 0; i -= 1) {
      const victim = this.victims[i];
      if (!victim) continue;
      if (weapon.age < victim.at) {
        const span = Math.max(0.01, victim.at - victim.from);
        victim.player?.flail(
          (weapon.age - victim.from) * 2.74 + victim.index * 0.39,
        );
        weapon.doom(victim, Math.min(1, (weapon.age - victim.from) / span));
        continue;
      }
      weapon.finish(victim);
      // Numbered returns and bales take the real puppet with them.
      if (victim.sprite.parent === this.on.stage.actors)
        victim.sprite.destroy({ children: true });
      this.victims.splice(i, 1);
    }
  }

  /** A short drive may end and vanish before this display frame. */
  crush(s: FuryState, ev: Extract<FuryEvent, { type: 'bowled' }>) {
    return (
      this.weapon instanceof Chipper &&
      this.weapon.straw.crush(s.time, ev, this.on.stage.layout.span)
    );
  }

  /** Advances the weapon on stage and everyone waiting for it. */
  update(dt: number, s?: FuryState) {
    const weapon = this.weapon;
    if (!weapon) return;
    weapon.age += dt;
    if (weapon instanceof Chipper) weapon.drive(s);
    this.settle(weapon);
    if (this.running) this.running = weapon.step(dt);
    if (this.running || this.victims.length > 0) return;
    weapon.dispose();
    this.weapon = null;
  }

  /** Removes the weapon and anyone still waiting for it. */
  clear() {
    for (const victim of this.victims.splice(0))
      victim.sprite.destroy({ children: true });
    this.weapon?.dispose();
    this.weapon = null;
    this.running = false;
  }
}
