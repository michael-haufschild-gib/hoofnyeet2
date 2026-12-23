import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Rank } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';
import { Magistrate } from './outfit';

/** The first frame with wood on wood. */
export const GAVEL_STRIKE = 0.41;
const OPEN = 0.76;

/** A verdict from the bench. The hammer comes down before anyone is allowed a vote. */
export class Appeal {
  readonly view = new Container({ label: 'appeal' });
  private readonly judge: Magistrate;
  private readonly queen: Magistrate;
  private readonly heart: Sprite;
  private readonly block: Sprite;
  private readonly approved: boolean;
  private readonly royal: boolean;

  constructor(art: FuryArt, grade: Rank, first: string, second: string) {
    this.approved = grade === 'S' || grade === 'A';
    this.royal = grade === 'S';
    this.judge = new Magistrate(art, 'red', first);
    this.judge.view.x = 100;
    this.queen = new Magistrate(art, 'queen', second);
    this.queen.view.x = -16;
    this.view.addChild(this.judge.view, this.queen.view);
    this.block = stuntProp(art, 'objection', this.judge.view, 5, 42, 'block');
    this.block.x = -46;
    this.heart = stuntProp(art, 'objection', this.queen.view, 6, 44, 'heart');
  }

  /** A stiff vote rattles the powdered hair. The arm rests on the block before rising to cheer. @hot */
  pose(t: number, splash: number) {
    const impact = Math.sin(Math.PI * ease.linear((t - GAVEL_STRIKE) / 0.18));
    const smile = this.approved && t > 0.55;
    const swing = ease.linear((t - 0.29) / 0.12);
    // Peak just before impact, carrying speed into the block.
    const bang =
      swing * swing * (2 - swing) - ease.smoothstep((t - 0.47) / 0.29);
    const toss = Math.sin(Math.PI * ease.linear((t - GAVEL_STRIKE) / 0.35));
    const chuckle = smile
      ? Math.sin(29 * t) * ease.smoothstep((t - 0.55) / 0.075)
      : 0;
    const dismay = this.approved
      ? 0
      : Math.sin(Math.PI * ease.linear((t - 1.1) / 0.72));
    const pout = ease.smoothstep((t - 0.61) / 0.31);
    const tilt = 0.22 * bang + (smile ? 0.16 : -0.13) * pout - 0.19 * dismay;
    const judge = this.judge;
    judge.sit(t, smile, impact * 7 + 2 * chuckle, tilt + 0.09 * chuckle);
    judge.wig.position.set(12, -41 - 25 * toss);
    judge.wig.rotation += 0.6 - 0.72 * toss;
    const lift = Math.sin(Math.PI * ease.linear(t / 0.33));
    const wind = lift * lift;
    // At full reach the striking face meets the block and follows its recoil.
    judge.arm.position.set(
      -25 + 13.2 * bang - 5 * wind - impact,
      -41 - 22.8 * bang + 2 * impact,
    );
    judge.arm.rotation =
      -0.49 + 0.4 * wind - 1.66 * bang + 0.15 * chuckle - 0.36 * dismay;
    this.block.y = -15 + 2 * impact;
    this.block.rotation = -0.09 * impact;
    this.curtsey(t, impact, dismay);
    if (splash > 0 && splash < 0.4) this.duck(splash);
  }

  // Queen shields her face first. Red cranes around her to see what landed.
  private duck(age: number) {
    const fan =
      ease.smoothstep(age / 0.1) - ease.smoothstep((age - 0.22) / 0.17);
    const peek =
      ease.smoothstep((age - 0.1) / 0.1) - ease.smoothstep((age - 0.25) / 0.15);
    const { queen, judge } = this;
    queen.neck.rotation += 0.21 * fan;
    queen.arm.y -= 8 * fan;
    queen.arm.rotation += (0.48 - queen.arm.rotation) * fan;
    queen.arm.scale.x += 0.14 * fan;
    judge.neck.x -= 7 * peek;
    judge.neck.rotation -= 0.29 * peek;
    judge.wig.y -= 6 * peek;
    judge.wig.rotation += 0.24 * peek;
  }

  private curtsey(t: number, impact: number, dismay: number) {
    const hiding =
      ease.smoothstep((t - 0.3) / 0.27) -
      ease.smoothstep((t - 0.6) / 0.19) +
      0.86 * dismay;
    const kiss = this.approved
      ? ease.smoothstep((t - 0.64) / 0.12) - ease.smoothstep((t - 1.1) / 0.2)
      : 0;
    const flutter = Math.sin(t * 26);
    const queen = this.queen;
    queen.sit(
      t,
      kiss > 0.46 || dismay > 0.83,
      5 * impact,
      0.1 + 0.22 * kiss - 0.21 * hiding + 0.037 * flutter,
    );
    queen.wig.position.set(9, -48 - 12 * impact);
    queen.wig.rotation += 0.16 * hiding;
    queen.arm.position.set(-20 + 5 * kiss, -36 + 4 * kiss - 2 * flutter);
    queen.arm.rotation = -0.41 + 0.7 * hiding + 0.18 * flutter - 0.76 * kiss;
    queen.arm.scale.x = 0.43 + 0.084 * flutter;
    const p = ease.linear((t - OPEN) / 0.62);
    this.heart.visible = this.approved && p > 0 && p < 1;
    this.heart.position.set(
      -21 - 90 * p,
      -88 - 94 * ease.outQuad(p) + 12 * Math.sin(p * 7),
    );
    const size = (this.royal ? 0.36 : 0.26) * ease.outBack(p * 4);
    this.heart.scale.set(size);
    this.heart.rotation = -0.23 + 0.38 * Math.sin(p * 6);
    this.heart.alpha = 1 - ease.smoothstep((p - 0.72) / 0.28);
  }
}
