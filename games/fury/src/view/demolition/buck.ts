import { Graphics } from 'pixi.js';
import { createScope, ease } from '../../../../../packages/core/src/index';
import {
  attachmentAt,
  channelAt,
  composeSkin,
  createPose,
  slotAt,
  type Pose,
  type Rig,
} from '../../../../../packages/rig/src/index';
import { RigView } from '../../../../../packages/rig-pixi/src/index';
import { PONY_BODY_Y } from '../../rigs/pony';
import { ponyGround } from '../../rigs/pony-ground';
import { ponyPoseLayer } from '../../rigs/pony-layer';
import { demolitionResult, workshopTick } from '../../sim/demolition';
import { STEP } from '../../sim/tuning';
import type { FuryEvent, FuryState, Side } from '../../sim/types/types';
import type { PonyArt } from '../pony/coats';
import { tetherTail } from '../pony/extras';
import { PonyMoves } from '../pony/moves';
import { PonyPortrait } from '../pony/portrait';
import { HoofMark, StrikingHoof } from '../pony/strike';
import type { ScrapVault } from './vault';

type Strike = Extract<FuryEvent, { type: 'kick' }>;

function knee(rig: Rig, name: string, across: number, fold: number) {
  return {
    x: channelAt(rig, name, 'x'),
    angle: channelAt(rig, name, 'rotate'),
    slot: slotAt(rig, name),
    across,
    fold,
  };
}

function joints(rig: Rig) {
  return {
    look: channelAt(rig, 'head', 'scaleX'),
    neck: channelAt(rig, 'head', 'x'),
    chin: channelAt(rig, 'head', 'y'),
    nod: channelAt(rig, 'head', 'rotate'),
    shift: channelAt(rig, 'body', 'x'),
    tailX: channelAt(rig, 'tail', 'x'),
    tailY: channelAt(rig, 'tail', 'y'),
    tailTurn: channelAt(rig, 'tail', 'rotate'),
    pitch: channelAt(rig, 'body', 'rotate'),
    rear: channelAt(rig, 'body', 'y'),
    face: slotAt(rig, 'head'),
    wink: attachmentAt(rig, 'face:wink'),
    flying: attachmentAt(rig, 'face:roar'),
    bent: attachmentAt(rig, 'bentLeg'),
    legs: [
      knee(rig, 'backLeg1', -11, 0.7),
      knee(rig, 'backLeg2', 13, 1.12),
      knee(rig, 'frontLeg1', 12, -0.96),
      knee(rig, 'frontLeg2', -15, -0.6),
    ],
    lost: attachmentAt(rig, 'face:aghast'),
  };
}

function steer(pose: Pose, channel: number, value: number, weight: number) {
  const origin = pose.local[channel] ?? 0;
  pose.local[channel] = origin + (value - origin) * weight;
}

/** A single athlete. Both controls drive rear shoes, even on the roof. */
export class ScrapBuck {
  readonly view;
  readonly pose;
  readonly rig;
  readonly shadow = new Graphics({ label: 'standing mark' })
    .ellipse(0, 0, 67, 9)
    .fill({ color: 0x260c1c, alpha: 0.44 });
  private readonly scope = createScope('demolition pony');
  private readonly rigView;
  private readonly portrait;
  private readonly moves;
  private readonly stance;
  private readonly ground;
  private readonly input = {
    time: 0,
    kick: null,
    gather: 0,
    hitAt: null,
    rampage: false,
    swagger: 0,
    cool: false,
    lastHeart: false,
  };
  private readonly joints;
  private readonly near;
  private readonly far;
  private readonly points = { [-1]: new HoofMark(), 1: new HoofMark() };
  private readonly at = { [-1]: -1, 1: -1 };
  private lead: Side = -1;

  constructor(images: PonyArt, rig: Rig) {
    this.rig = rig;
    this.joints = joints(rig);
    this.pose = createPose(rig);
    this.moves = new PonyMoves(rig);
    this.stance = ponyPoseLayer(rig);
    this.ground = ponyGround(rig);
    this.rigView = new RigView(rig, images.frame, this.scope);
    this.rigView.skin(composeSkin(rig, ['buttercup']));
    this.view = this.rigView.view;
    this.view.label = 'Buttercup';
    this.portrait = new PonyPortrait(rig, this.view, images);
    this.portrait.dress('buttercup');
    this.near = new StrikingHoof(-1, rig, this.pose, this.view, this.scope);
    this.far = new StrikingHoof(-1, rig, this.pose, this.view, this.scope, 1);
    this.near.dress();
    this.far.dress();
  }

  kick(s: FuryState, ev: Strike) {
    this.lead = ev.side;
    this.at[ev.side] = s.time;
    this.moves.attacks.kick(s, ev);
    this.portrait.buck(s.time);
  }

  private glance(s: FuryState) {
    const time = s.time;
    const { local, attachment } = this.pose;
    const j = this.joints;
    const swing = Math.sin(5.2 * time);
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
    this.cheer((workshopTick(s.step - s.levelStep) - round.ticks) * STEP);
  }

  private cheer(age: number) {
    const { local, attachment } = this.pose;
    const j = this.joints;
    const beat = age - 0.16;
    if (beat <= 0) return;
    const leap = ease.linear(beat / 0.59);
    const rear = 4 * leap * (1 - leap);
    local[j.rear] = (local[j.rear] ?? 0) - 28 * rear;
    local[j.pitch] = (local[j.pitch] ?? 0) - 0.53 * rear;
    local[j.nod] = (local[j.nod] ?? 0) + rear * 0.4;
    attachment[j.face] = j.wink;
  }

  // Fold into a front-on silhouette at the apex. The shoulders and hips
  // turn under the face so the bridle never teleports across the torso.
  private bound(v: ScrapVault) {
    const p = this.pose;
    const j = this.joints;
    const { rise, turn, crouch } = v;
    const air = ease.smoothstep(rise / 0.62);
    const profile = 1 - turn;
    steer(p, j.shift, 0, air);
    steer(p, j.rear, PONY_BODY_Y, air);
    p.local[j.rear] =
      (p.local[j.rear] ?? PONY_BODY_Y) - rise * v.lift + crouch * 8;
    steer(p, j.pitch, 0.38 * profile, air);
    steer(p, j.neck, 32 * profile, air);
    steer(p, j.chin, -40, air);
    steer(p, j.nod, -0.63 * profile, air);
    // Bring the root, 16 px to the right of the curl, onto the centreline
    // before the flip. The hair trails the push and rises clear of the shoes.
    steer(p, j.tailX, -16, turn * air);
    steer(p, j.tailTurn, (0.35 + 0.84 * rise) * profile, air);
    if (air > 0.45) p.attachment[j.face] = j.flying;
    for (const leg of j.legs) {
      const hip = (p.local[leg.x] ?? 0) * profile + leg.across * turn * v.side;
      steer(p, leg.x, hip, air);
      const curl = leg.fold * profile + turn * v.side * leg.across * -0.055;
      steer(p, leg.angle, Math.PI / 2 + curl, air);
      if (air > 0.45 || crouch > 0.5) p.attachment[leg.slot] = j.bent;
    }
  }

  private plant(t: number, v: ScrapVault, key: Side, foot: StrikingHoof) {
    const shoe = v.shoes[key];
    const mark = this.points[key];
    const at = this.at[key];
    if (at >= 0) mark.strike(shoe.x - v.x, shoe.y, at, at);
    // Bend the knee out of the way of the other heel under a roof stomp.
    const bow = -key * v.side * 13 * v.rise;
    foot.apply(this.pose, t, mark, v.side, true, bow);
  }

  /** The planted shoe stays with its panel while the rider crosses and lands. */
  draw(s: FuryState, v: ScrapVault) {
    const t = s.time;
    this.view.x = this.shadow.x = v.x;
    this.shadow.alpha = 1 - v.rise * 0.76;
    this.view.scale.x = v.side;
    this.input.time = t;
    this.input.gather = s.pony.queued[-1] || s.pony.queued[1] ? 0.65 : 0;
    this.moves.update(s, null);
    this.moves.sample(this.pose);
    this.stance(this.rig, this.pose, this.input);
    this.glance(s);
    if (v.rise || v.crouch) this.bound(v);
    tetherTail(this.joints, this.pose);
    this.portrait.take.stage(s, this.pose, t);
    this.ground(this.pose, false);
    this.plant(t, v, this.lead, this.near);
    this.plant(t, v, this.lead === 1 ? -1 : 1, this.far);
    this.rigView.apply(this.pose);
    this.portrait.draw(s, this.pose, t, v.side, 0);
  }

  dispose() {
    this.scope.dispose();
    this.shadow.destroy({ context: true });
  }
}
