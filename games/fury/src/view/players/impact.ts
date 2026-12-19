import { ease } from '../../../../../packages/core/src/index';
import type { CastMember } from './member';
import { Player } from './player';
import type { FuryEvent, Side } from '../../sim/types/types';
import type { PonyView } from '../pony-view';
import { CONTACT_LANE, CONTACT_TIME } from '../pony/strike';
import { COUNTER_FLIGHT } from '../headliners/counter';
import { safeToe } from './runway';

type Kick = Extract<FuryEvent, { type: 'kick' }>;
/** Physical contact with a cast member while its pose is still on stage. */
export type Collision =
  | Extract<FuryEvent, { type: 'hit' | 'hurt' | 'block' | 'bonk' }>
  | (Extract<FuryEvent, { type: 'bowled' }> & { bale?: true });
type Place = { x: number; y: number };
type Target = Pick<
  CastMember,
  'x' | 'y' | 'sprite' | 'shadow' | 'player' | 'cover'
>;
type Kind = 'shoe' | 'splash' | 'ram' | 'repel' | 'pancake';

const CONTACT_DEPTH: Record<Kind, number> = {
  shoe: CONTACT_LANE,
  splash: 5,
  pancake: 3,
  ram: 6,
  repel: 6,
};

const RECOVER = 0.085;
const BOUNCE = 0.17;

/** One captured pose, including the point of flesh that was hit. */
class Blow {
  readonly member: Target;
  readonly kind: Kind;
  private readonly side: Side;
  private readonly pony: PonyView;
  private readonly flank: Place;
  private readonly bellows: Player | null;
  private readonly origin: Place;
  private readonly radius: number;
  private readonly size: Place;
  private readonly rotation: number;
  private readonly z: number;
  private readonly upright: boolean;
  private readonly c: number;
  private readonly s: number;
  private readonly force: number;
  private readonly flight: number;
  readonly point = { x: 0, y: 0 };
  private at: number;
  private drawn = false;
  private age = 0;
  after: (() => void) | null = null;

  constructor(
    member: Target,
    flank: Place,
    h: number,
    pony: PonyView,
    ev: Collision,
    time: number,
    kind: Kind,
    edge: number,
  ) {
    const { sprite, x, y } = member;
    this.member = member;
    this.kind = kind;
    this.side = ev.side;
    this.pony = pony;
    this.at = time;
    this.flight =
      ev.type === 'hit' && ev.returned !== undefined ? COUNTER_FLIGHT : 0;
    this.origin = { x, y };
    this.radius = Math.min(82, h * 0.43);
    this.size = { x: sprite.scale.x, y: sprite.scale.y };
    this.z = sprite.zIndex;
    this.rotation = sprite.rotation;
    this.c = Math.cos(this.rotation);
    this.s = Math.sin(this.rotation);
    this.upright =
      Math.abs(this.c) >= Math.abs(this.s) !== (kind === 'pancake');
    this.flank = flank;
    this.bellows =
      ev.type === 'hit' &&
      ev.kind === 'bellows' &&
      member.player instanceof Player
        ? member.player
        : null;
    const pressure = compression(ev);
    // A heavy chassis takes most of its blow in the joints.
    this.force = h < 180 ? pressure : pressure * 0.45;
    this.squeeze(edge);
  }

  /** Pin the far edge so the face folds inward as the heel ploughs through it. */
  private squeeze(edge: number) {
    const { member, side, flank, c, s, point } = this;
    const { sprite } = member;
    const t = ease.smoothstep(this.age / CONTACT_TIME);
    this.bellows?.exhale(t);
    member.cover?.fold(t);
    const pressure = this.force * (1 - t * 0.87);
    const narrow = 1 - pressure;
    const bulge = 1 + pressure * 0.53;
    const kx = this.upright ? narrow : bulge;
    const ky = this.upright ? bulge : narrow;
    const x = flank.x * this.size.x * kx,
      y = flank.y * this.size.y * ky;
    const dx = x * c - y * s;
    const dy = x * s + y * c;
    const ram = this.kind === 'ram' || this.kind === 'repel';
    const drive = this.kind === 'pancake' ? 0 : side * pressure * this.radius;
    member.x = ram ? side * (46 - 8 * t) - dx : this.origin.x + drive;
    if (this.kind === 'shoe')
      member.x -= side * Math.max(0, side * (member.x + dx) - edge);
    member.y = ram
      ? Math.min(-40, Math.max(-74, this.origin.y + dy)) - dy
      : this.origin.y + (this.kind === 'pancake' ? pressure * this.radius : 0);
    sprite.position.set(member.x, member.y);
    sprite.scale.set(this.size.x * kx, this.size.y * ky);
    sprite.zIndex = CONTACT_DEPTH[this.kind];
    sprite.alpha = 1;
    point.x = member.x + dx;
    point.y = member.y + dy;
    member.shadow.x = member.x;
    if (this.kind === 'shoe')
      this.pony.strike(side, point.x, point.y, this.at, sprite);
  }

  private restore() {
    const sprite = this.member.sprite;
    this.bellows?.exhale(1);
    this.member.cover?.fold(1);
    sprite.scale.copyFrom(this.size);
    sprite.zIndex = this.z;
  }

  private bounce(elapsed: number) {
    const { member, side } = this;
    const { sprite } = member;
    const t = ease.linear(elapsed / BOUNCE);
    sprite.rotation = this.rotation + side * t * 1.15;
    sprite.position.set(
      member.x + side * t * 106,
      member.y - 44 * 4 * t * (1 - t) + 18 * t,
    );
    sprite.alpha = 1 - t * t;
    member.shadow.alpha = 0.25 * sprite.alpha;
    member.shadow.x = sprite.x;
    return t >= 1;
  }

  /** A hitch can drain an entire hit between draws. Even that contact gets one frame. */
  advance(time: number, edge: number) {
    if (!this.drawn && time - this.at > CONTACT_TIME) this.at = time;
    this.drawn = true;
    this.age = time - this.at;
    if (this.holding()) {
      this.squeeze(edge);
      return false;
    }
    this.restore();
    if (this.after) {
      this.after();
      return true;
    }
    const elapsed = this.age - CONTACT_TIME;
    if (this.kind === 'ram') return this.bounce(elapsed);
    return elapsed >= RECOVER;
  }

  holding() {
    // A living thrower keeps moving. A defeated one must stay on stage until its round arrives.
    const wait = this.after ? this.flight : 0;
    return this.age <= CONTACT_TIME + wait + 1e-7;
  }

  /** Ease a survivor back into the moving pose, taking the short way round a flip. */
  follow() {
    const { member } = this;
    const { sprite } = member;
    // The target kept moving through the hold. Pay back that distance
    // over the whole release instead of piling it onto the first frame.
    const t = (this.age - CONTACT_TIME) / RECOVER;
    const catchUp = Math.min(1, (t * (CONTACT_TIME + RECOVER)) / this.age);
    member.x = this.origin.x + (member.x - this.origin.x) * catchUp;
    member.y = this.origin.y + (member.y - this.origin.y) * catchUp;
    const turn = sprite.rotation - this.rotation;
    sprite.rotation =
      this.rotation +
      Math.atan2(Math.sin(turn), Math.cos(turn)) * ease.outCubic(t);
    sprite.position.set(member.x, member.y);
    member.shadow.x = member.x;
  }
}

function compression(ev: Collision) {
  if (ev.type === 'hit' && ev.returned !== undefined) return 0;
  if (ev.type === 'bowled') return ev.bale ? 0.75 : 0.46;
  return ev.type === 'hit' && ev.grade === 'perfect' ? 0.34 : 0.25;
}

/** A cleave can stage its secondary victims first. Only the chosen strike line receives the shoe. */
export function caughtByHoof(
  aim: Kick,
  ev: Extract<FuryEvent, { type: 'hit' }>,
) {
  return (
    !ev.source &&
    ev.returned === undefined &&
    ev.side === aim.side &&
    Math.abs(ev.x) === aim.d &&
    ev.y === aim.y
  );
}

/** All the active impacts, including two legs connecting between draws. */
export class Blows {
  private aim: Kick | null = null;
  private edge = safeToe(290);
  private readonly active = new Map<number, Blow>();

  /** The matching hit follows in this same batch, sometimes behind a cleave. */
  expect(ev: Kick) {
    this.aim = ev.d > 0 ? ev : null;
  }

  private classify(ev: Collision, surviving: boolean): Kind {
    if (ev.type === 'bowled') return ev.bale ? 'pancake' : 'splash';
    if (ev.type !== 'hit') return surviving ? 'repel' : 'ram';
    const aim = this.aim;
    if (!aim || !caughtByHoof(aim, ev)) return 'splash';
    this.aim = null;
    return 'shoe';
  }

  /** Anchor this kick to the original painted actor before a flip, kill or retreat can replace it. */
  land(
    member: Target,
    flank: Place,
    h: number,
    pony: PonyView,
    ev: Collision,
    time: number,
    surviving: boolean,
  ) {
    // A cleaved round can hit its owner in the same swing. Keep the one
    // compression already pinned to the heel while the barrel kicks back.
    if (ev.type === 'hit' && ev.returned !== undefined) {
      const direct = this.active.get(ev.uid);
      if (direct?.kind === 'shoe' && direct.holding()) return;
    }
    const kind = this.classify(ev, surviving);
    this.active.set(
      ev.uid,
      new Blow(member, flank, h, pony, ev, time, kind, this.edge),
    );
  }

  /** The visible contact in lane coordinates. */
  point(uid: number) {
    return this.active.get(uid)?.point;
  }

  /** Hold the actor behind the leg through compression, then hand it off to its normal exit. */
  after(uid: number, release: () => void) {
    const blow = this.active.get(uid);
    if (blow?.holding()) blow.after = release;
    else release();
  }

  /** Resolve both sides independently before the pony poses. */
  update(time: number, span: number) {
    this.edge = safeToe(span);
    for (const [uid, blow] of this.active) {
      if (blow.advance(time, this.edge)) this.active.delete(uid);
    }
  }

  /** Repose a survivor only when its foot has let go. */
  held(uid: number) {
    return this.active.get(uid)?.holding() ?? false;
  }

  /** Bridge the hit to the moving mark on the far side. */
  follow(uid: number) {
    this.active.get(uid)?.follow();
  }

  /** An attacker driven back out stays in view through the flinch. */
  busy(uid: number) {
    return this.active.has(uid);
  }

  /** A super can take a survivor mid-recovery, and springs reuse their ticket for another actor. */
  forget(uid: number) {
    this.active.delete(uid);
  }

  /** Forget all cues from a stage that has been torn down. */
  clear() {
    this.aim = null;
    this.active.clear();
  }
}
