import { Sprite } from 'pixi.js';
import type { Side, SuperId } from '../../sim/types/types';
import type { Remains } from '../players/fall';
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
  feed(remains: Remains) {
    const weapon = this.weapon;
    if (!weapon) return false;
    const sprite = new Sprite(remains.texture);
    sprite.anchor.set(0.5);
    sprite.position.set(remains.x, remains.y);
    sprite.setSize(remains.width, remains.height);
    if (remains.flip < 0) sprite.scale.x *= -1;
    sprite.zIndex = -2;
    this.on.stage.actors.addChild(sprite);
    const at = Math.max(weapon.age + 0.06, weapon.reach(remains.x, this.fed));
    this.victims.push({
      sprite,
      x: remains.x,
      y: remains.y,
      w: remains.width,
      h: remains.height,
      blood: remains.blood,
      from: weapon.age,
      at,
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
        weapon.doom(victim, Math.min(1, (weapon.age - victim.from) / span));
        continue;
      }
      weapon.finish(victim);
      victim.sprite.destroy();
      this.victims.splice(i, 1);
    }
  }

  /** Advances the weapon on stage and everyone waiting for it. */
  update(dt: number) {
    const weapon = this.weapon;
    if (!weapon) return;
    weapon.age += dt;
    this.settle(weapon);
    if (this.running) this.running = weapon.step(dt);
    if (this.running || this.victims.length > 0) return;
    weapon.dispose();
    this.weapon = null;
  }

  /** Removes the weapon and anyone still waiting for it. */
  clear() {
    for (const victim of this.victims.splice(0)) victim.sprite.destroy();
    this.weapon?.dispose();
    this.weapon = null;
    this.running = false;
  }
}
