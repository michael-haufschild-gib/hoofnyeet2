import type { Texture } from 'pixi.js';
import { ease, type Tier } from '../../../../../../packages/core/src/index';
import type { Phase, Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { DinnerBell } from './feast';
import { RoyalHeist } from './moon';

/** Keep the main stunt in the portrait crop. The ridge is the first row of the fighting lane. */
export const DINNER_FIT = {
  moon: { x: 850, ridge: 0.6, ground: 603, height: 445 },
  feast: { x: 484, ridge: 0.65, ground: 638, height: 335 },
} as const;

const TOUCH = 0.1;
const RELEASE = 0.128;

class Stroke {
  private when = -1;
  private pressure = 0;

  /** Keep position continuous if this foot lands again before the previous recoil ends. */
  kick(seconds: number) {
    this.pressure = this.sample(seconds);
    this.when = seconds;
  }

  sample(seconds: number) {
    const age = seconds - this.when;
    if (this.when < 0 || age < 0) return 0;
    const approach = ease.smoothstep(age / TOUCH);
    const recover = ease.smoothstep((age - RELEASE) / 0.23);
    return this.pressure * (1 - approach) + approach - recover;
  }
}

/** A world clock and two independent contacts. No pose depends on seeing the previous frame. */
export class DinnerMotion {
  readonly view;
  private readonly stage: RoyalHeist | DinnerBell;
  private readonly fit;
  private readonly left = new Stroke();
  private readonly right = new Stroke();
  private struck: number | null = null;
  private served: number | null = null;
  private airborne = 0;
  private lastKick = -1;

  constructor(
    scene: keyof typeof DINNER_FIT,
    picture: Texture,
    sheet: Texture,
    art: FuryArt,
  ) {
    this.fit = DINNER_FIT[scene];
    this.stage =
      scene === 'moon'
        ? new RoyalHeist(sheet, art)
        : new DinnerBell(sheet, art);
    this.view = this.stage.view;
    this.view.scale.set(picture.width / 1536, picture.height / 1024);
  }

  /** Keep the grip and the rim in view when a landscape phone can only see the bottom of the sky. */
  fitSky(top: number, visible = 1, focus = 0.5) {
    const { x, ground, height } = this.fit;
    const room = ground + 1024 * top - 8;
    const rig = this.stage.rig;
    rig.pivot.set(x, ground);
    rig.position.set(x, ground);
    const floor = this.stage instanceof RoyalHeist ? 0.35 : 0.51;
    rig.scale.set(Math.max(floor, Math.min(1, room / height)));
    if (this.stage instanceof DinnerBell)
      this.stage.setTable(visible, focus, room);
  }

  /** The first special or wounded boss permanently turns the tables. @hot */
  wreck(seconds: number) {
    if (this.struck === null) this.struck = seconds;
  }

  /** The knockout earns the lift. Let the verdict and any length of shopping finish before the cut. */
  serve(seconds: number, phase: Phase) {
    if (phase === 'clear') {
      this.wreck(seconds);
      this.served ??= seconds;
    } else if (
      phase === 'travel' &&
      this.served !== null &&
      this.stage instanceof DinnerBell
    ) {
      this.stage.depart(seconds - this.served);
    }
  }

  /** Either foot can catch the same falling prop. Bring it back to the new contact first. */
  private flight(seconds: number) {
    const age = seconds - this.lastKick;
    if (this.lastKick < 0 || age < 0) return 0;
    const lift = ease.linear((age - RELEASE) / 0.48);
    return (
      this.airborne * (1 - ease.smoothstep(age / TOUCH)) + 4 * lift * (1 - lift)
    );
  }

  /** React once per connected hoof, including a simultaneous pair. @hot */
  kick(seconds: number, side: Side) {
    if (this.struck !== null && this.stage instanceof RoyalHeist)
      this.stage.orbit.push(seconds - this.struck, side);
    const leg = side === -1 ? this.left : this.right;
    leg.kick(seconds);
    this.airborne = this.flight(seconds);
    this.lastKick = seconds;
  }

  /** Hold the painting still during the dissolve or a crop through the mechanism. @hot */
  frame(seconds: number, tier: Tier, cutoff: number, fadeDuration: number) {
    const active = seconds >= fadeDuration && cutoff >= this.fit.ridge - 0.004;
    const t = active ? seconds - fadeDuration : 0;
    const age =
      this.struck === null || !active
        ? -1
        : seconds - Math.max(this.struck, fadeDuration);
    const clock = active ? seconds : -1;
    this.stage.frame(
      t,
      tier,
      age,
      this.left.sample(clock),
      this.right.sample(clock),
      this.flight(clock),
      this.served === null || !active ? -1 : seconds - this.served,
    );
  }
}
