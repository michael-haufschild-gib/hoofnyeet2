import type { Container } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import {
  LOCAL_OFFSET,
  POSE_STRIDE,
  WORLD_OFFSET,
} from '../../../../../packages/rig/src/index';
import type { Enemy, Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import type { CastMember } from '../players/member';
import { Player } from '../players/player';
import { riderPage } from '../players/program';
import { booking } from '../players/roles';
import { Rider, type Saddle } from './rider';
import { RIDER_SEATS } from './seats';

const LIMIT = 24;
const MARGIN = 95;
const X = POSE_STRIDE + LOCAL_OFFSET.x;
const Y = POSE_STRIDE + LOCAL_OFFSET.y;

class Pile implements Saddle {
  readonly passengers: Rider[] = [];
  readonly member: CastMember;
  private readonly back: number;
  private readonly high: number;
  private readonly joint: number;
  private readonly bind: Float64Array | null;
  readonly scale: number;
  side: Side;
  distance = 0;
  struck = -1;
  x = 0;
  y = 0;
  spacing = 1;
  lean = 0;
  sin = 0;
  cos = 1;
  windup = 0;
  crush = 0;
  recoil = 0;
  alpha = 1;

  constructor(e: Enemy, member: CastMember, count: number) {
    this.member = member;
    const tall = member.standingHeight;
    const rig =
      member.player instanceof Player ? booking(member.actor).rig : null;
    const pin = RIDER_SEATS[member.actor] ?? 28;
    const name = typeof pin === 'number' ? undefined : pin[2];
    this.joint = name ? (rig?.boneIndex.get(name) ?? -1) * POSE_STRIDE : -1;
    const unit = this.joint < 0 ? tall / 100 : 1;
    this.back = unit * (typeof pin === 'number' ? 15 : pin[0]);
    this.high = unit * (typeof pin === 'number' ? pin : pin[1]);
    this.side = e.side;
    this.scale = Math.min(
      0.86,
      tall * 0.0085,
      Math.max(0.57, 0.667 + tall * 0.00115 - count * 0.028),
    );
    this.bind = rig?.setup ?? null;
  }

  /** A lid can move by a whole rider's height while its plate stands still. @hot */
  private perch(player: Player) {
    const { sprite } = this.member;
    const p = player.pose.world;
    const { joint, back, high } = this;
    const x =
      (p[joint + WORLD_OFFSET.tx] ?? 0) +
      back * (p[joint + WORLD_OFFSET.a] ?? 1) -
      high * (p[joint + WORLD_OFFSET.c] ?? 0);
    const y =
      (p[joint + WORLD_OFFSET.ty] ?? 0) +
      back * (p[joint + WORLD_OFFSET.b] ?? 0) -
      high * (p[joint + WORLD_OFFSET.d] ?? 1);
    this.x =
      sprite.x + x * sprite.scale.x * this.cos - y * sprite.scale.y * this.sin;
    this.y =
      sprite.y + x * sprite.scale.x * this.sin + y * sprite.scale.y * this.cos;
  }

  /** Follow the first moving joint relative to its rest pose. Body shapes
   * differ, so a big windup can pull the seat only as far as the shoulder. @hot */
  private saddle() {
    const { player, sprite, def } = this.member;
    const { bind } = this;
    this.lean = !bind && def.gait === 'roll' ? 0 : sprite.rotation;
    this.cos = Math.cos(this.lean);
    this.sin = Math.sin(this.lean);
    if (this.joint >= 0 && player instanceof Player) return this.perch(player);
    let behind = this.side * this.back * (1 - 0.29 * this.crush);
    let high = this.high * (1 + 0.16 * this.crush);
    if (bind && player instanceof Player) {
      const p = player.pose.local;
      const sway = (p[X] ?? 0) - (bind[X] ?? 0);
      const hop = (p[Y] ?? 0) - (bind[Y] ?? 0);
      behind += sprite.scale.x * Math.min(8, Math.max(-8, sway));
      high -= sprite.scale.y * Math.min(11, Math.max(-11, hop));
    }
    this.x = sprite.x + behind * this.cos + high * this.sin;
    this.y = sprite.y + behind * this.sin - high * this.cos;
  }

  /** A held actor can leave the sim for several frames before its impact releases. @hot */
  follow(time: number, span: number) {
    const { sprite } = this.member;
    if (Math.abs(sprite.x) > span + MARGIN) {
      for (const rider of this.passengers) rider.view.visible = false;
      return;
    }
    this.alpha = sprite.alpha;
    this.windup = ease.smoothstep((355 - this.distance) / 132);
    this.crush = ease.linear(
      2.8 * (1 - Math.abs(sprite.scale.x) / Math.max(0.001, sprite.scale.y)),
    );
    this.saddle();
    this.recoil = 1 - ease.smoothstep((time - this.struck) / 0.26);
    this.spacing =
      1 -
      0.24 * this.crush -
      0.16 * ease.smoothstep((120 + Math.abs(this.x) - span) / 85);
    for (const rider of this.passengers) rider.hang(this, time);
  }
}

/** The riders stay upstage of all live threats, even while flying off their porter. */
export class MountedMob {
  private readonly art: FuryArt;
  private readonly layer: Container;
  private readonly piles = new Map<number, Pile>();
  private readonly loose: Rider[] = [];
  private readonly pool: Rider[] = [];

  constructor(art: FuryArt, layer: Container) {
    this.art = art;
    this.layer = layer;
  }

  private retire(rider: Rider) {
    rider.view.removeFromParent();
    if (this.pool.length < LIMIT) this.pool.push(rider);
    else rider.view.destroy({ children: true });
  }

  /** Only dress arrivals once they can reach the camera. The order in
   * which they board is also the reverse of their order of departure. */
  place(
    e: Enemy,
    stop: number,
    member: CastMember,
    time: number,
    span: number,
  ) {
    const count = e.riders ?? 0;
    let pile = this.piles.get(e.uid);
    if (pile && pile.member !== member) {
      this.drop(e.uid);
      pile = undefined;
    }
    if (count <= 0) return this.drop(e.uid);
    if (!pile) {
      if (Math.abs(member.sprite.x) > span + MARGIN) return;
      pile = new Pile(e, member, count);
      this.piles.set(e.uid, pile);
    }
    pile.side = e.side;
    pile.distance = e.d;
    if (count === pile.passengers.length) return;
    this.seat(pile, e.uid, stop, count);
    // A second blow may arrive before the first draw of this actor.
    pile.follow(time, span);
  }

  private seat(pile: Pile, uid: number, stop: number, count: number) {
    const seats = pile.passengers;
    while (seats.length > count) {
      const spare = seats.pop();
      if (spare) this.retire(spare);
    }
    while (seats.length < count) {
      const rider = this.pool.pop() ?? new Rider();
      rider.dress(
        this.art,
        riderPage(stop),
        uid,
        seats.length,
        pile.member.lane,
        !!pile.member.cover,
      );
      seats.push(rider);
      this.layer.addChild(rider.view);
    }
  }

  private fling(rider: Rider, side: Side, time: number, hard: boolean) {
    if (!rider.view.visible) return this.retire(rider);
    if (this.loose.length === LIMIT) {
      const first = this.loose.shift();
      if (first) this.retire(first);
    }
    rider.launch(side, time, hard);
    this.loose.push(rider);
  }

  /** Peel from the top, preserving every origin across simultaneous releases. */
  scatter(uid: number, n: number, side: Side, time: number, hard: boolean) {
    const pile = this.piles.get(uid);
    if (!pile) return;
    pile.struck = time;
    for (let i = 0; i < n; i++) {
      const rider = pile.passengers.pop();
      if (!rider) break;
      this.fling(rider, side, time, hard);
    }
    if (!pile.passengers.length) this.piles.delete(uid);
  }

  /** Death and costume changes retire only those still mounted. */
  drop(uid: number) {
    const pile = this.piles.get(uid);
    if (!pile) return;
    this.piles.delete(uid);
    for (const rider of pile.passengers) this.retire(rider);
  }

  /** Read each final sprite transform after the track bend, squeeze and recoil. */
  update(time: number, span: number) {
    if (!this.piles.size && !this.loose.length) return;
    for (const pile of this.piles.values()) pile.follow(time, span);
    let keep = 0;
    for (const rider of this.loose) {
      if (rider.tumble(time, span)) this.loose[keep++] = rider;
      else this.retire(rider);
    }
    this.loose.length = keep;
  }

  /** Release detached sprites too, before their atlas leaves the trip. */
  clear() {
    for (const uid of this.piles.keys()) this.drop(uid);
    for (const rider of this.loose) this.retire(rider);
    this.loose.length = 0;
    for (const rider of this.pool) rider.view.destroy({ children: true });
    this.pool.length = 0;
  }
}
