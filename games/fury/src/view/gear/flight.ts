import { Sprite } from 'pixi.js';
import type { FuryState } from '../../sim/types/types';
import { rampage } from '../../sim/combat/slay';
import { millSalute } from './hats';
import type { FuryArt } from '../art';

/** Angel wings for a rampage, and a jetpack for the commute between worlds. */
export class Flight {
  readonly farWing: Sprite;
  readonly nearWing: Sprite;
  readonly jetpack: Sprite;
  /** 0..1: how far off the ground the jetpack has the pony. */
  lift = 0;
  /** From circling above the pony to tucked along her back. */
  salute = 0;
  private spread = 0;

  /** The salute briefly brings her down to size without clipping her wings. */
  get swagger() {
    return this.spread * (1 - this.salute);
  }

  constructor(art: FuryArt) {
    this.farWing = this.wing(art, 0xc9c2dd);
    this.nearWing = this.wing(art, 0xffffff);
    this.jetpack = new Sprite(art.common('sprites/jetpack'));
    this.jetpack.anchor.set(0.5, 0.35);
    this.jetpack.rotation = Math.PI / 2;
    this.jetpack.position.set(-14, -42);
  }

  private wing(art: FuryArt, tint: number) {
    const wing = new Sprite(art.common('sprites/wing-left'));
    wing.anchor.set(0.92, 0.95);
    wing.tint = tint;
    return wing;
  }

  /** Fold the feathers along the back while the hats bow. The tips follow the last downstroke. @hot */
  private beat(wing: Sprite, flap: number) {
    const spread = this.spread;
    const far = wing === this.farWing;
    const fold = this.salute;
    const high = 0.5 + flap * (far ? 0.8 : 1) + (far ? 0.18 : 0);
    const low = (far ? -0.96 : -1.12) + 0.15 * flap;
    wing.visible = spread > 0.03;
    wing.width = 52 * spread * (1 - 0.24 * fold);
    wing.height = 88 * spread * (1 - 0.18 * fold);
    wing.position.set((far ? 16 : 6) - 10 * fold, -30 + (far ? 0 : 4 * fold));
    wing.rotation = high + (low - high) * fold;
  }

  /** Carry the flap through a bow or a jet-assisted trip to the next stop. @hot */
  update(time: number, dt: number, s: FuryState) {
    const raging = rampage(s) ? 1 : 0;
    this.spread += (raging - this.spread) * Math.min(1, dt * 5);
    this.salute = millSalute(s);
    this.lift +=
      ((s.phase === 'travel' ? 1 : 0) - this.lift) * Math.min(1, dt * 5);
    const flap = Math.sin(time * 16) * 0.42;
    this.beat(this.farWing, flap);
    this.beat(this.nearWing, flap);
    this.jetpack.visible = this.lift > 0.03;
    const burn = 1 + Math.sin(time * 47) * 0.04;
    this.jetpack.width = 52 * this.lift;
    this.jetpack.height = 58 * this.lift * burn;
  }
}
