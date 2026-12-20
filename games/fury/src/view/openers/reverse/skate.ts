import { Container, Point } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { headlinerPath } from '../../players/program';
import { Debris } from '../debris';
import { gesture, stagePin } from '../first/cameo';

/** The skate gives its owner a lethal pedicure and hangs the toe tag on the runner. */
export class Pedicure {
  private readonly chips = new Container();
  private readonly spray = new Debris(this.chips);
  private readonly joint = new Point();
  private readonly blade;
  private readonly tag;
  private readonly foot;
  private readonly bite;
  private readonly face;
  private readonly rig;

  constructor(body: Container, art: FuryArt, full: boolean) {
    const rig = stagePin(body, 'frostbite');
    this.rig = rig;
    this.bite = stagePin(rig, 'bite');
    this.tag = stagePin(rig, 'tag');
    this.foot = stagePin(rig, 'foot');
    this.blade = stagePin(rig, 'blade');
    this.face = stagePin(rig, 'monocle');
    this.blade.zIndex = this.foot.zIndex + 0.5;
    this.tag.zIndex = this.bite.zIndex + 0.5;
    this.chips.zIndex = this.tag.zIndex + 0.5;
    rig.addChild(this.chips);
    rig.sortChildren();
    const nail = art.frame(headlinerPath('frostbite'), 25, 69, 31, 34);
    const spread = full ? 1 : 0.69;
    for (let i = 0; i < 5; i++) {
      const cut = 0.27 + 0.037 * i;
      this.spray.toss(
        nail,
        'pedicure',
        cut,
        0.6,
        (41 - i * 3) * spread,
        (-75 + i * 58) * spread,
        (-217 - i * 24) * spread,
        182 * spread,
        6 - i * 2.4,
      );
      this.spray.toss(
        art.common('carnage/droplet'),
        'slush',
        cut + 0.022,
        0.45,
        (34 + i) * spread,
        (-134 + i * 61) * spread,
        (-85 - i * 35) * spread,
        87 * spread,
        i - 4,
      );
    }
  }

  /** During a charge the toes reverse under a forward-facing monocle. @hot */
  pose(p: number, body: Container, side: number, span: number) {
    const { foot, blade, tag, rig, joint } = this;
    const outward = foot.scale.x * blade.scale.x < 0;
    const edge = outward ? Math.min(span - 140, 190) : Math.min(span - 94, 222);
    const tuck = ease.outCubic(p / 0.48);
    body.x += (side * edge - body.x) * tuck;
    body.y += 10 * tuck;
    const turn = gesture(p, 0.045, 0.425) * (1 - gesture(p, 0.73, 0.97));
    const caught = gesture(p, 0.2, 0.415) * (1 - gesture(p, 0.76, 0.98));
    const sign = Math.sign(blade.scale.x);
    joint.set(-89, 41);
    rig.toLocal(joint, foot, joint);
    blade.x += (joint.x - blade.x) * turn;
    blade.y += (joint.y - blade.y) * turn;
    blade.rotation += sign * (1.53 * turn - 0.12 * Math.sin(p * Math.PI * 4));
    joint.set(-92, 4);
    rig.toLocal(joint, blade, joint);
    tag.x += (joint.x - tag.x) * caught;
    tag.y += (joint.y - tag.y) * caught;
    // A non-uniform squeeze puts the joint's rotation into the skew.
    const angle = tag.rotation - tag.skew.x;
    const lean = Math.atan2(Math.sin(angle), Math.cos(angle));
    tag.rotation += (sign * (0.34 + 0.55 * Math.sin(p * 14)) - lean) * caught;
    this.face.y -= 16 * caught;
    this.bite.y += 47 * turn;
    this.bite.rotation += sign * 0.32 * turn;
    foot.updateLocalTransform();
    this.chips.setFromMatrix(foot.localTransform);
    this.spray.update(p, -91, -27);
  }
}
