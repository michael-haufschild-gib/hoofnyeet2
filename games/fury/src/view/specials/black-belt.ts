import { Container, Graphics, type PointData, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { laneDepth, laneRise } from '../players/runway';
import type { FuryStage } from '../stage';
import { BlackBeltTwin } from './dojo';
import { Jimothy } from './jimothy';
import { StoolDragon } from './dragon';
import { stuntProp } from '../gear/acts';

class Dojo {
  private readonly lane = new Container({ label: 'dirty dojo' });
  readonly dragon: StoolDragon;
  private readonly twin = new Container({ label: 'takeoff' });
  private readonly fighter: BlackBeltTwin;
  private readonly mount: Jimothy;
  private readonly rush: Sprite[] = [];
  private readonly disc: Sprite;
  private readonly shadow = new Graphics()
    .ellipse(0, 0, 61, 10)
    .fill({ color: 0x461925, alpha: 0.34 });

  constructor(art: FuryArt, side: Side, back: Container, front: Container) {
    this.dragon = new StoolDragon(art);
    this.fighter = new BlackBeltTwin(art);
    back.addChild(this.lane);
    this.lane.scale.x = side;
    this.lane.addChild(this.shadow);
    for (let i = 0; i < 4; i++) {
      const dart = stuntProp(art, 'shitstorm', this.lane, 10, 72, 'mud');
      this.rush.push(dart);
    }
    this.mount = new Jimothy(art);
    this.lane.addChild(this.dragon.view, this.mount.view, this.twin);
    this.twin.scale.set(0.79);
    this.twin.addChild(this.fighter.view);
    this.disc = stuntProp(art, 'shitstorm', front, 11, 142, 'parry');
    this.disc.anchor.set(0.21, 0.5);
    this.disc.scale.x *= side;
  }

  /** Trailing fists mark the safe area. A kick wheels a slash across the lead knuckles. @hot */
  pose(t: number, x: number, rise: number, snap: number) {
    this.shadow.x = x;
    this.shadow.scale.x = 0.75 + 0.15 * Math.cos(t * 36);
    this.lane.y = -rise;
    const lift = Math.sin(Math.PI * ease.linear(t / 0.5));
    this.mount.pose(t, x, snap);
    this.twin.position.set(
      x - 17 * this.twin.scale.x,
      -99 - 22 * lift + 3 * Math.sin(44 * t),
    );
    this.fighter.pose(t, snap);
    this.dragon.pose(t, x, snap);
    this.disc.visible = snap > 0;
    const side = this.lane.scale.x;
    this.disc.position.set(side * 101, -65);
    this.disc.rotation = side * (2 * snap - 1.3);
    this.disc.alpha = 0.87 * snap;
    this.salvo(t, x);
  }

  private salvo(t: number, x: number) {
    for (let i = 0; i < this.rush.length; i++) {
      const shot = this.rush[i];
      if (!shot) continue;
      const phase = t * 3.8 + i * 0.25;
      const p = phase - Math.floor(phase);
      shot.position.set(
        37 + (x - 36) * p,
        -41 - 22 * i - 27 * Math.sin(p * 3.14),
      );
      shot.rotation = 0.35 - 0.7 * p;
      shot.alpha = 0.94 * Math.sin(p * Math.PI);
      shot.scale.x = 0.29 + 0.39 * p;
    }
  }
}

/** Two corn-nunchuck artists hatch a pair of independently hinged dragons at the turn. */
export class BlackBelt {
  private readonly back = new Container({ label: 'dung-fu' });
  private readonly front = new Container({ label: 'parries' });
  private readonly left: Dojo;
  private readonly right: Dojo;

  constructor(stage: Pick<FuryStage, 'decor' | 'fx'>, art: FuryArt) {
    this.left = new Dojo(art, -1, this.back, this.front);
    this.right = new Dojo(art, 1, this.back, this.front);
    this.visible = false;
    stage.decor.addChild(this.back);
    stage.fx.addChild(this.front);
  }

  set visible(shown: boolean) {
    this.back.visible = shown;
    this.front.visible = shown;
  }

  /** The gulp hits the real mouth through the head's turn, kick recoil and rising lane. */
  swallow(side: Side, out: PointData) {
    const { dragon } = side === -1 ? this.left : this.right;
    const { spit } = dragon;
    if (!this.back.visible || !dragon.view.visible || !spit.parent)
      return false;
    this.back.toLocal(spit.position, spit.parent, out);
    return true;
  }

  /** Use the same bend in the runway as the victims. Keep the flying feet visible on top. */
  pose(t: number, reach: number, span: number, left: number, right: number) {
    const depth = laneDepth(span, reach);
    const x = reach - depth;
    const y = laneRise(depth);
    const amount = Math.min(1, t * 20 + 0.45, (1 - t) * 12);
    this.back.alpha = amount;
    this.front.alpha = amount;
    this.left.pose(t, x, y, left);
    this.right.pose(t, x, y, right);
    return this.back;
  }
}
