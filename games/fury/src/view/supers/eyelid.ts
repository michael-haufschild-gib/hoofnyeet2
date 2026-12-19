import { Container, type Sprite, type PointData } from 'pixi.js';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { pictureOf } from '../gear/acts';
import { EVIL_EYE } from '../players/program';

/** Seconds before the pupil locks and the beam strikes. */
export const EYE_LOCK = 0.38;
/** Seconds the beam takes to reach the far end of the lane. */
export const EYE_SWEEP = 0.62;

function fraction(t: number) {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
}

/** A bloodshot socket, two gripping claws, an independent pupil and one very unwilling tear. */
export class Eyelid {
  private readonly stage: Container;
  private readonly face = new Container({ label: 'eyelid' });
  private readonly iris: Sprite;
  private readonly lens: Sprite;
  private readonly brow: Sprite;
  private readonly left: Sprite;
  private readonly right: Sprite;
  private readonly tear: Sprite;
  private readonly drop = { x: 0, y: 0 };
  private readonly side: Side;

  constructor(art: FuryArt, stage: Container, side: Side) {
    this.side = side;
    this.stage = stage;
    const base = pictureOf(art.frame(EVIL_EYE, 0, 0, 520, 284), 184);
    this.iris = pictureOf(art.frame(EVIL_EYE, 528, 0, 192, 192), 84);
    this.iris.label = 'pupil';
    this.brow = pictureOf(art.frame(EVIL_EYE, 0, 288, 348, 124), 63);
    const claw = art.frame(EVIL_EYE, 352, 288, 124, 124);
    this.left = pictureOf(claw, 84);
    this.right = pictureOf(claw, 84);
    this.right.scale.x *= -1;
    this.lens = pictureOf(art.frame(EVIL_EYE, 536, 196, 184, 184), 71);
    this.tear = pictureOf(art.frame(EVIL_EYE, 476, 292, 56, 96), 39);
    this.tear.label = 'weeper';
    this.tear.anchor.set(0.5, 1);
    this.face.addChild(
      base,
      this.iris,
      this.lens,
      this.brow,
      this.left,
      this.right,
    );
    stage.addChild(this.face, this.tear);
  }

  private grip(age: number, stare: number, recoil: number) {
    const slip = fraction((age - 1.12) / 0.13) - fraction((age - 1.25) / 0.1);
    const out = 128 + 14 * stare;
    this.left.position.set(-out, 10 - 24 * recoil + 19 * slip);
    this.left.rotation = -0.08 + stare * 0.28 + slip * 0.44;
    this.right.position.set(out, 17 + 17 * recoil - 18 * stare);
    this.right.rotation = 0.23 - 0.3 * stare;
    this.brow.position.set(
      -7 * this.side * stare,
      -54 + 19 * stare - 14 * recoil,
    );
    this.brow.rotation = this.side * (-0.11 + 0.22 * stare - 0.17 * slip);
  }

  private blink(age: number, stare: number, recoil: number, sweep: number) {
    const aim = fraction((age - 0.12) / 0.15);
    const shock = fraction((age - 1.1) / 0.19);
    this.iris.position.set(
      this.side * (-22 + 24 * aim + 32 * sweep - 59 * shock),
      3 + 8 * aim - 8 * shock,
    );
    const diameter = 77 - 15 * stare + 16 * recoil + 11 * shock;
    this.iris.setSize(diameter, diameter);
    this.lens.position.copyFrom(this.iris.position);
    this.lens.rotation = this.side * (age * 3.2 + stare * 1.8 + sweep * 3.7);
    const armed =
      fraction((age - 0.21) / 0.15) * (1 - fraction((age - 1.08) / 0.09));
    this.lens.visible = armed > 0;
    const wide = armed * (67 - 15 * stare + 20 * recoil);
    this.lens.setSize(wide, wide);
  }

  // The root of the tear stays stuck to the lower lid until the recoil shakes it free.
  private weep(age: number, span: number) {
    const wet = fraction((age - 0.24) / 0.43);
    const fall = Math.max(0, (age - 0.67) / 0.51);
    const t = Math.min(1, fall);
    const splash = fraction((fall - 0.98) * 7);
    const fade = fraction((fall - 1.12) * 6);
    const pos = this.drop;
    pos.x = -this.side * 62;
    pos.y = 34 + wet * 41;
    this.stage.toLocal(pos, this.face, pos);
    this.tear.position.set(
      pos.x - this.side * t * span * 0.13,
      pos.y * (1 - t * t) + 6 * t * t,
    );
    this.tear.rotation = -this.side * t * (1 - splash) * 0.37;
    this.tear.visible = wet > 0 && fade < 1;
    this.tear.alpha = 1 - fade;
    this.tear.setSize(
      wet * (26 + 53 * splash),
      wet * (43 + 8 * t - 42 * splash),
    );
  }

  /** Emit from the moving disc in the beam’s own space after the body banks and recoils. */
  focus(age: number, span: number, sky: number, muzzle: PointData) {
    const stare =
      fraction(age / 0.37) * (1 - fraction((age - EYE_LOCK) / 0.19));
    const recoil =
      fraction((age - EYE_LOCK) / 0.06) * (1 - fraction((age - 0.44) / 0.23));
    const leave = fraction((age - 1.3) / 0.25);
    const sweep = fraction((age - EYE_LOCK) / EYE_SWEEP);
    const open = fraction(age / 0.17);
    const scale = Math.min(1, span / 295, sky / 299) * (1 - leave * 0.95);
    const body = this.face;
    body.position.set(
      this.side * (Math.min(span * 0.29, 121) + 18 * sweep - 12 * recoil),
      -Math.min(sky * 0.59, 273) - 14 * recoil,
    );
    body.scale.set(
      scale * (0.63 + 0.37 * open + 0.05 * stare),
      scale * open * (1 - 0.17 * stare + recoil * 0.31),
    );
    body.rotation = this.side * (0.12 - 0.23 * sweep + 0.13 * recoil);
    body.visible = leave < 1;
    this.grip(age, stare, recoil);
    this.blink(age, stare, recoil, sweep);
    this.weep(age, span);
    muzzle.x = 0;
    muzzle.y = 0;
    this.stage.toLocal(muzzle, this.iris, muzzle);
  }
}
