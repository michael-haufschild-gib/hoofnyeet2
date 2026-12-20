import { Graphics } from 'pixi.js';
import { createScope, ease } from '../../../../../packages/core/src/index';
import {
  attachmentAt,
  channelAt,
  composeSkin,
  createPose,
  slotAt,
  type Rig,
} from '../../../../../packages/rig/src/index';
import { RigView } from '../../../../../packages/rig-pixi/src/index';
import { ponyGround } from '../../rigs/pony-ground';
import { ponyPoseLayer } from '../../rigs/pony-layer';
import { demolitionResult } from '../../sim/demolition';
import { STEP } from '../../sim/tuning';
import type { FuryEvent, FuryState, Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { PonyArt } from '../pony/coats';
import { PonyMoves } from '../pony/moves';
import { PonyPortrait } from '../pony/portrait';
import { HoofMark, StrikingHoof } from '../pony/strike';

type Strike = Extract<FuryEvent, { type: 'kick' }>;

function joints(rig: Rig, side: Side) {
  return {
    look: channelAt(rig, 'head', 'scaleX'),
    neck: channelAt(rig, 'head', 'x'),
    chin: channelAt(rig, 'head', 'y'),
    nod: channelAt(rig, 'head', 'rotate'),
    pitch: channelAt(rig, 'body', 'rotate'),
    rear: channelAt(rig, 'body', 'y'),
    face: slotAt(rig, 'head'),
    wink: attachmentAt(rig, side === 1 ? 'face:wink' : 'face:grin'),
    lost: attachmentAt(rig, 'face:aghast'),
  };
}

/** Each double has her own hind hoof, kick track and over-the-shoulder glance. */
export class ScrapBuck {
  readonly view;
  readonly pose;
  readonly rig;
  readonly shadow = new Graphics({ label: 'standing mark' })
    .ellipse(0, 0, 67, 9)
    .fill({ color: 0x260c1c, alpha: 0.44 });
  private readonly scope = createScope('demolition pony');
  private readonly side;
  private readonly rigView;
  private readonly portrait;
  private readonly moves;
  private readonly stance;
  private readonly ground;
  private readonly joints;
  private readonly foot;
  private readonly point = new HoofMark();
  private at = -1;

  constructor(art: FuryArt, rig: Rig, side: Side, edge: number) {
    this.rig = rig;
    this.side = side;
    this.joints = joints(rig, side);
    const images = new PonyArt(art, null);
    this.pose = createPose(rig);
    this.moves = new PonyMoves(rig);
    this.stance = ponyPoseLayer(rig);
    this.ground = ponyGround(rig);
    this.rigView = new RigView(rig, images.frame, this.scope);
    this.rigView.skin(composeSkin(rig, ['buttercup']));
    this.view = this.rigView.view;
    this.view.label = side === -1 ? 'Buttercup left' : 'Buttercup right';
    this.view.scale.x = side;
    this.view.x = this.shadow.x = side * (edge + 91);
    this.portrait = new PonyPortrait(rig, this.view, images);
    this.portrait.dress('buttercup');
    this.foot = new StrikingHoof(-1, rig, this.pose, this.view, this.scope);
    this.foot.dress();
  }

  kick(s: FuryState, ev: Strike) {
    if (ev.side !== this.side) return;
    this.at = s.time;
    // The other thumb can own the latest aim on the same tick. Each double bucks alone.
    const local =
      s.pony.aim === ev.side ? s : { ...s, pony: { ...s.pony, aim: ev.side } };
    this.moves.attacks.kick(local, ev);
  }

  private glance(s: FuryState) {
    const time = s.time;
    const { local, attachment } = this.pose;
    const j = this.joints;
    const swing = Math.sin(5.2 * time + this.side);
    local[j.look] = -(local[j.look] ?? 1);
    local[j.neck] = (local[j.neck] ?? 47) - 16;
    local[j.chin] = (local[j.chin] ?? -27) - 11;
    local[j.nod] = (local[j.nod] ?? 0) + 0.069 * swing;
    const round = s.demolition;
    if (!round) return;
    const result = demolitionResult(round);
    if (result === 'playing') return;
    if (result === 'timeout') {
      attachment[j.face] = j.lost;
      local[j.chin] = (local[j.chin] ?? 0) + 7;
      return;
    }
    this.cheer((s.step - s.levelStep - round.ticks) * STEP);
  }

  private cheer(age: number) {
    const { local, attachment } = this.pose;
    const j = this.joints;
    const beat = age - (this.side === 1 ? 0.31 : 0.16);
    if (beat <= 0) return;
    const leap = ease.linear(beat / 0.59);
    const rear = 4 * leap * (1 - leap);
    local[j.rear] = (local[j.rear] ?? 0) - 28 * rear;
    local[j.pitch] = (local[j.pitch] ?? 0) - 0.53 * rear;
    local[j.nod] = (local[j.nod] ?? 0) + rear * 0.4;
    attachment[j.face] = j.wink;
  }

  /** The shoe follows the failing panel while the actual strike owns contact. */
  draw(s: FuryState, edge: number, height: number) {
    const t = s.time;
    const gather = s.pony.queued[this.side] ? 0.65 : 0;
    this.moves.update(s, null);
    this.moves.sample(this.pose);
    this.stance(this.rig, this.pose, {
      time: t + this.side * 0.18,
      kick: null,
      gather,
      hitAt: null,
      rampage: false,
      swagger: 0,
      cool: false,
      lastHeart: false,
    });
    this.glance(s);
    this.portrait.take.stage(s, this.pose, t);
    this.ground(this.pose, false);
    if (this.at >= 0)
      this.point.strike(
        this.side * edge - this.view.x,
        -height,
        this.at,
        this.at,
      );
    this.foot.apply(this.pose, t, this.point, this.side, false);
    this.rigView.apply(this.pose);
    this.portrait.draw(s, this.pose, t, this.side);
  }

  dispose() {
    this.scope.dispose();
    this.shadow.destroy({ context: true });
  }
}
