import { Container, type Texture } from 'pixi.js';
import type { Player } from '../players/player';
import type { FuryCues } from '../../audio/player';
import type { Side } from '../../sim/types/types';
import type { Arena } from '../arena/arena';
import type { FuryArt } from '../art';
import type { CastView } from '../cast';
import type { Gore } from '../gore';
import type { CombatInk } from '../fx/combat-ink';
import type { Lens } from '../shaders/lens';
import type { Rupture } from '../shaders/rupture';
import type { FuryStage } from '../stage';

/** What a weapon can reach to make its mess. The show satisfies it. */
export interface Theatre {
  stage: FuryStage;
  cast: CastView;
  arena: Arena;
  art: FuryArt;
  gore: Gore;
  ink: CombatInk;
  lens: Lens;
  rupture: Rupture;
  cues: FuryCues;
  /** Cosmetic randomness; never feeds back into the simulation. */
  roll: () => number;
}

/**
 * Someone a super has already killed in the simulation, kept on stage until
 * the weapon visibly gets to them.
 */
export interface Victim {
  uid: number;
  sprite: Container;
  player: Player | undefined;
  texture: Texture;
  sx: number;
  sy: number;
  startAngle: number;
  /** Where they stood when the weapon fired. */
  x: number;
  y: number;
  w: number;
  h: number;
  blood: number;
  /** Weapon age at which they were handed over, and at which they end. */
  from: number;
  at: number;
  index: number;
}

/** Sprays a victim across the scenery where it stands. */
export function splatter(on: Theatre, victim: Victim, dir: number, power = 1) {
  const { gore, arena, roll } = on;
  gore.spray(victim.x, victim.y, victim.blood, 26, dir, power);
  gore.giblets(victim.x, victim.y, victim.blood, 3, dir);
  gore.stain(victim.x, 6 + roll() * 20, victim.blood, 1.2);
  arena.crowd.splash(victim.x, victim.blood, 0.45);
}

/** World position as 0..1 across the screen, for the shaders. */
export function unitAt(on: Theatre, x: number, y: number) {
  const layout = on.stage.layout;
  return {
    x: (layout.cx + x * layout.zoom) / layout.width,
    y: (layout.ground + y * layout.zoom) / layout.height,
  };
}

/** One lane-clearing weapon while it is on screen. */
export abstract class Weapon {
  /** Seconds since it was fired. */
  age = 0;
  protected readonly on: Theatre;
  protected readonly side: Side;
  /** The sweep passes between the bodies it collected and the next live kicks. */
  protected readonly view = new Container();

  constructor(on: Theatre, side: Side) {
    this.on = on;
    this.side = side;
    this.view.zIndex = -1;
    on.stage.actors.addChild(this.view);
  }

  /** Half the width of the lane the player can see, in track units. */
  protected get span() {
    return this.on.stage.layout.span;
  }

  /** How much sky the player can see above the track, in track units. */
  protected get sky() {
    const layout = this.on.stage.layout;
    return layout.ground / layout.zoom;
  }

  /** Weapon age at which it reaches the `index`th victim, who stood at `x`. */
  abstract reach(x: number, index: number): number;

  /** Moves the weapon's own sprites. False once it has left the stage. */
  abstract step(dt: number): boolean;

  /** Poses a victim that is still waiting; `k` runs 0..1 up to its end. */
  doom(victim: Victim, k: number) {
    victim.sprite.x = victim.x + Math.sin(this.age * 80 + victim.index) * 3 * k;
  }

  /** Ends a victim. */
  finish(victim: Victim) {
    splatter(this.on, victim, this.side);
  }

  /** Removes the weapon's sprites. */
  dispose() {
    this.view.destroy({ children: true, context: true });
  }
}
