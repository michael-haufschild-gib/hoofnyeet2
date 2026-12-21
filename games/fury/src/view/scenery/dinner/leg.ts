import { Container, type Sprite } from 'pixi.js';
import type { FuryArt } from '../../art';
import { dinnerJoint } from './pieces';

/** The same moustache as Dad. Shared sheets survive both restaurants' dissolves. */
export class RunningLeg {
  readonly view = new Container({ label: 'escapee', visible: false });
  private readonly left: Sprite;
  private readonly right: Sprite;
  private readonly bone: Sprite;
  private readonly brow: Sprite;

  constructor(parent: Container, art: FuryArt) {
    parent.addChild(this.view);
    const boot = art.cutout('bonebroth', 5);
    this.left = dinnerJoint(this.view, boot, -14, 31, 79, 13);
    this.right = dinnerJoint(this.view, boot, 14, 31, 79, 13);
    this.left.scale.set(-0.39, 0.39);
    this.right.scale.copyFrom(this.left.scale);
    this.left.label = 'trotting bone';
    this.right.label = 'trotting hoof';
    this.bone = dinnerJoint(
      this.view,
      art.cutout('bonebroth', 3),
      0,
      -20,
      10,
      72,
    );
    this.bone.scale.set(0.75);
    const meat = dinnerJoint(
      this.view,
      art.cutout('forelock', 4),
      0,
      -7,
      85,
      63,
    );
    meat.tint = 0xff9a50;
    meat.rotation = -1.04;
    this.brow = dinnerJoint(
      this.view,
      art.cutout('forelock', 10),
      4,
      -16,
      72,
      72,
    );
    this.brow.label = 'dinner shades';
    this.brow.scale.set(0.83);
    dinnerJoint(
      this.view,
      art.cutout('forelock', 11),
      12,
      15,
      72,
      72,
    ).scale.set(0.69);
  }

  /** Keep one foot under the thigh as the other one comes up to pass it. @hot */
  pedal(age: number) {
    const stride = Math.sin(age * 23);
    this.left.rotation = stride * 1.06;
    this.right.rotation = -stride * 1.06;
    this.left.y = 31 - Math.max(0, 19 * stride);
    this.right.y = 31 + Math.min(0, 19 * stride);
    this.bone.rotation = -1.05 + 0.24 * stride;
    this.brow.rotation = 0.11 * stride;
  }
}
