import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Enemy } from '../../sim/types/types';
import type { CastMember } from '../players/member';
import { midwayJoint } from '../scenery/midway/mechanism';
import type { MidwaySheet } from '../scenery/midway/pages';

/** The same inflatable is passed from the swimming approach to the rescue. */
export class RubberDuck {
  readonly view = new Container();
  readonly head: Sprite;
  readonly ring: Sprite;

  constructor(sheet: MidwaySheet) {
    this.ring = midwayJoint(this.view, sheet, 'ring', 0, 0, 31, 31);
    this.head = midwayJoint(this.view, sheet, 'duck', -22, 0, 27, 35);
  }
}

/** A jointed pair of paddles and one detachable tube. */
export class Breaststroke {
  readonly view = new Container({ label: 'duck paddle', visible: false });
  private readonly arm: Sprite;
  private readonly rear: Sprite;
  private tube: RubberDuck;
  uid = -1;

  constructor(sheet: MidwaySheet) {
    this.rear = midwayJoint(this.view, sheet, 'arm', -28, 12, 23, 40);
    this.rear.tint = 0xd8f5ff;
    this.tube = new RubberDuck(sheet);
    this.view.addChild(this.tube.view);
    this.arm = midwayJoint(this.view, sheet, 'arm', 19, 7, 23, 40);
    this.arm.scale.set(1.08);
  }

  /** The far hand reaches forward while the near hand pulls the tube under the belly. @hot */
  stroke(m: CastMember, e: Enemy, angle: number, wet: number) {
    const { view, arm, rear, tube } = this;
    const pull = Math.sin(angle);
    const rise = Math.cos(angle);
    this.uid = e.uid;
    view.visible = true;
    view.position.set(m.x, m.y + (1 - wet) * m.def.h * e.size * 0.38);
    view.rotation = m.sprite.rotation * 0.45;
    view.zIndex = m.sprite.zIndex + 0.08;
    const scale = wet * Math.min(1.44, (m.def.h * e.size) / 98);
    view.scale.set(scale * e.side, scale);
    view.alpha = m.sprite.alpha * ease.smoothstep((wet - 0.05) / 0.31);
    arm.position.set(10 + 11 * pull, 8 + 8 * rise);
    arm.rotation = angle - 1.19 + 0.27 * pull;
    rear.position.set(-21 - 6 * pull, 13 - 5 * rise);
    rear.rotation = angle - 1.19 + Math.PI - 0.27 * pull;
    // The lifeguard has his own duck sewn into his costume.
    tube.view.visible = e.actor !== 'soggy';
    tube.view.position.set(0, 34);
    tube.view.rotation = 0.11 * pull;
    tube.view.scale.set(1);
    tube.ring.scale.set(1.58, 0.89);
    tube.head.position.set(-31, -3);
    tube.head.rotation = -0.21 - 0.24 * rise;
  }

  /** Hand over the entire attachment at the release pose. A spare waits for the next swimmer. */
  transfer(layer: Container, spare: RubberDuck) {
    const tube = this.tube;
    // At a hitch the renderer's cached world matrix can predate the strike.
    // Both roots share lane axes. Carry the negative scale through a left turn.
    this.view.updateLocalTransform();
    this.view.localTransform.apply(tube.view.position, tube.view.position);
    tube.view.rotation =
      this.view.rotation + Math.sign(this.view.scale.x) * tube.view.rotation;
    tube.view.scale.copyFrom(this.view.scale);
    layer.addChild(tube.view);
    this.view.addChildAt(spare.view, 1);
    this.tube = spare;
    spare.view.label = 'duck tube';
    this.view.visible = false;
    return tube;
  }

  get floating() {
    return this.view.visible && this.tube.view.visible;
  }
}
