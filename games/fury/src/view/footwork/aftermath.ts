import { Container, Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryArt } from '../art';
import { stuntPicture } from './scored';

/** A fan of real cutouts. Launches from the impact plane, never from the top of the screen. */
export class RedWake {
  readonly view = new Container({ label: 'red wake' });
  private readonly spill: Sprite;
  private readonly pieces: Sprite[] = [];
  constructor(art: FuryArt) {
    this.spill = this.view.addChild(new Sprite(art.common('carnage/splat')));
    this.spill.anchor.set(0.5);
    const fillings = [
      'carnage/heart',
      'carnage/droplet',
      'carnage/brain',
      'sprites/eye',
      'carnage/tooth',
      'carnage/droplet',
      'sprites/bone',
      'carnage/droplet',
    ] as const;
    for (let i = 0; i < 14; i++) {
      const texture = art.common(fillings[(i * 5) % 8] ?? 'carnage/droplet');
      const piece = this.view.addChild(new Sprite(texture));
      piece.anchor.set(0.5);
      this.pieces.push(piece);
    }
  }
  /** Deeper impacts reach farther sideways. Gravity pulls the clots back down around the surviving actor. */
  burst(age: number, x: number, y: number, power = 1, slant = 0) {
    const stage = this.view;
    stage.visible = age >= 0 && age < 86;
    if (!stage.visible) return;
    stage.position.set(x, y);
    stage.scale.set(power);
    const ink = ease.outCubic(age / 12) * (1 - ease.inCubic((age - 44) / 24));
    const fan = ease.outQuad(age / 18);
    const pool = (55 + 7 * power) * ink;
    stuntPicture(
      this.spill,
      slant * 0.18 * fan,
      3,
      pool,
      -slant * 0.00075,
      0.89 + fan * 0.56,
    );
    for (let i = 0; i < this.pieces.length; i++) {
      const piece = this.pieces[i];
      if (!piece) continue;
      this.toss(piece, i, age, slant);
    }
  }

  private toss(piece: Sprite, i: number, age: number, slant: number) {
    const launch = age - (i % 3) * 2;
    const arc = ease.linear(launch / (54 + ((i * 13) % 25)));
    const radius = (i % 2 ? -1 : 1) * (103 + ((i * 63) % 221));
    const height = 97 + ((i * 41) % 162);
    const travel = arc * (1.45 - 0.45 * arc);
    const dy = 4 * height * arc * (arc - 1) + 104 * arc * arc;
    const size =
      (22 + ((i * 19) % 41)) * (1 - ease.inQuad((arc - 0.65) / 0.35));
    const turn = i % 2 ? -7.4 : 5.8;
    stuntPicture(
      piece,
      (slant + radius) * travel,
      dy,
      launch > 0 ? size : 0,
      turn * arc,
    );
  }
}
