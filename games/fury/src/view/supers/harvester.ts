import { Container } from 'pixi.js';
import { createScope, ease } from '../../../../../packages/core/src/index';
import {
  createPose,
  IDENTITY_AFFINE,
  playClip,
  sample,
  solveWorld,
  LOCAL_OFFSET,
  POSE_STRIDE,
  type Rig,
  type Track,
} from '../../../../../packages/rig/src/index';
import { RigView } from '../../../../../packages/rig-pixi/src/index';
import { CHIPPER } from '../../sim/combat/supers';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { headlinerAct } from '../headliners/acts';
import { Rollers } from '../openers/grinder';
import { laneDepth, laneRise } from '../players/runway';

const SIZE = 0.83;

function bone(rig: Rig, id: 'wheel' | 'axle' | 'bag') {
  const index = rig.boneIndex.get(id);
  if (index === undefined) throw new RangeError('Missing combine joint ' + id);
  return index * POSE_STRIDE;
}

/** The Commissioner, commandeered. Its own hopper, mouth and tyres stay on the moving rig. */
export class Harvester {
  readonly view = new Container({ label: 'commandeered' });
  private readonly rig;
  private readonly puppet: RigView;
  private readonly rollers: Rollers;
  private readonly tracks: Track[] = [];
  private readonly idle = playClip(this.tracks, 0, 'idle', { loop: true });
  private readonly chew = playClip(this.tracks, 1, 'pitch');
  private readonly pose;
  private readonly back: number;
  private readonly front: number;
  private readonly pipe: number;
  private readonly feed: Container;
  private readonly side: Side;
  private readonly period: number;
  private last = -3;
  private bite = -3;

  constructor(art: FuryArt, side: Side) {
    const { rig, skin, period } = headlinerAct('baler');
    this.rig = rig;
    this.pose = createPose(rig);
    this.period = period;
    this.side = side;
    this.back = bone(rig, 'wheel') + LOCAL_OFFSET.rotate;
    this.front = bone(rig, 'axle') + LOCAL_OFFSET.rotate;
    this.pipe = bone(rig, 'bag');
    const pictures = art.headliner('baler');
    const scope = createScope('combine');
    this.puppet = new RigView(
      rig,
      (frame) => {
        const texture = pictures[Number(frame)];
        if (!texture) throw new RangeError('Missing combine part ' + frame);
        return texture;
      },
      scope,
    );
    this.puppet.skin(skin);
    this.view.addChild(this.puppet.view);
    this.view.once('destroyed', () => scope.dispose());
    this.view.scale.set(-side * SIZE, SIZE);
    const mill = this.puppet.view.getChildByLabel('mill');
    if (!mill) throw new Error('Missing roller bed');
    this.rollers = new Rollers(mill, art);
    // The feed socket fires eggs above the jaws. The teeth meet at the target.
    this.feed = this.puppet.socket('bullseye');
    this.chew.additive = true;
  }

  /** Open in anticipation. A train of victims keeps the rollers ratcheting. */
  swallow(at: number) {
    this.last = Math.max(this.last, at);
    if (at < this.bite || this.bite < 0) this.bite = at;
  }

  /** The real exit follows the bag's moving, hinged shoulder through the bite. */
  get spoutX() {
    const w = this.pose.world;
    return (
      this.view.x +
      this.view.scale.x * ((w[this.pipe + 4] ?? 0) + 18 * (w[this.pipe] ?? 1))
    );
  }

  /** Height of the spit measured in lane space. */
  get spoutY() {
    const w = this.pose.world;
    return (
      this.view.y +
      SIZE * ((w[this.pipe + 5] ?? 0) + 18 * (w[this.pipe + 1] ?? 0))
    );
  }

  /** Feed socket between the two rolling rows of teeth, in lane space. */
  get nipX() {
    return this.view.x + this.feed.x * this.view.scale.x;
  }

  /** Height of the rolling teeth. */
  get nipY() {
    return this.view.y + this.feed.y * SIZE;
  }

  /** Travel is measured on the same curved rail as the victims. @hot */
  drive(age: number, span: number) {
    const fall = ease.linear(age / CHIPPER.drop);
    const ground = Math.max(0, age - CHIPPER.drop);
    const d = CHIPPER.start + ground * CHIPPER.speed;
    const depth = laneDepth(span, d);
    const x = d - depth;
    this.view.visible = x < span + 180;
    if (!this.view.visible) return;
    const y =
      -570 * (1 - fall * fall) -
      laneRise(depth) +
      4 +
      Math.sin(age * 58) * fall * 1.8;
    this.view.position.set(this.side * x, y);
    this.idle.time = (age * 1.8) / this.period;
    this.chew.time = ease.linear((age - this.bite + 0.173) / 0.275);
    this.chew.alpha = 0.88;
    if (age > this.bite + 0.1) this.bite = this.last > age ? this.last : -3;
    sample(this.rig, this.tracks, 0, this.pose);
    this.pose.local[this.back] = -x / (59 * SIZE) - fall * 1.17;
    this.pose.local[this.front] = -x / (46 * SIZE) - fall * 1.88;
    solveWorld(this.rig, this.pose, IDENTITY_AFFINE);
    this.puppet.apply(this.pose);
    this.rollers.turn(age * 4.13, ease.smoothstep((age - CHIPPER.drop) / 0.11));
  }
}
