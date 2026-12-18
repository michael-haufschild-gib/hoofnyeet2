import { Sprite } from 'pixi.js';
import type { FuryArt } from '../art';

/** Angel wings for a rampage, and a jetpack for the commute between worlds. */
export class Flight {
  readonly farWing: Sprite;
  readonly nearWing: Sprite;
  readonly jetpack: Sprite;
  /** 0..1: how far off the ground the jetpack has the pony. */
  lift = 0;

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

  /** Flaps the wings by `spread` (0..1) and runs the jetpack when `flying`. */
  update(time: number, dt: number, spread: number, flying: boolean) {
    this.lift += ((flying ? 1 : 0) - this.lift) * Math.min(1, dt * 5);
    const flap = Math.sin(time * 16) * 0.42;
    for (const wing of [this.farWing, this.nearWing]) {
      const far = wing === this.farWing;
      wing.visible = spread > 0.03;
      wing.width = 52 * spread;
      wing.height = 88 * spread;
      wing.position.set(far ? 16 : 6, -30);
      wing.rotation = 0.5 + flap * (far ? 0.8 : 1) + (far ? 0.18 : 0);
    }
    this.jetpack.visible = this.lift > 0.03;
    const burn = 1 + Math.sin(time * 47) * 0.04;
    this.jetpack.width = 52 * this.lift;
    this.jetpack.height = 58 * this.lift * burn;
  }
}
