import { ease } from '../../../../../packages/core/src/index';
import type { CastMember } from './member';
import { Player } from './player';
import { isBank } from '../../sim/content/roster';
import type { Enemy, FuryEvent, Side } from '../../sim/types/types';
import type { PonyView } from '../pony-view';
import { CONTACT_LANE, CONTACT_TIME } from '../pony/strike';
import { Headliner } from '../headliners/headliner';
import { COUNTER_FLIGHT } from '../headliners/counter';
import { safeToe } from './runway';
import { bankGetaway, type Runaway } from './fall';

type Kick = Extract<FuryEvent, { type: 'kick' }>;
/** Physical contact with a cast member while its pose is still on stage. */
export type Collision =
  | { type: 'clang'; uid: number; side: Side }
  | Extract<FuryEvent, { type: 'hit' | 'hurt' | 'block' | 'bonk' }>
  | (Extract<FuryEvent, { type: 'bowled' }> & { bale?: true });
type Place = { x: number; y: number };
type Target = Pick<
  CastMember,
  'x' | 'y' | 'sprite' | 'shadow' | 'player' | 'cover' | 'actor'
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

function missedBank(member: Target, ev: Collision, kind: Kind) {
  const { player } = member;
  if (kind !== 'ram' || ev.type !== 'bonk' || !isBank(member.actor))
    return null;
  if (!(player instanceof Player)) return null;
  return { player, phase: player.scramble() };
}

/** One captured pose, including the point of flesh that was hit. */
class Blow {
  readonly member: Target;
  private readonly kind: Kind;
  private readonly side: Side;
  private readonly pony: PonyView;
  private readonly flank: Place;
  private readonly bellows: Player | null;
  private readonly bank: Runaway | null;
  private readonly origin;
  private readonly radius: number;
  private readonly size: Place;
  private readonly upright: boolean;
  private readonly c: number;
  private readonly s: number;
  private readonly force: number;
  private readonly holdTime: number;
  private readonly wound: boolean;
  private readonly flight: number;
  readonly point = { x: 0, y: 0 };
  private readonly at: number;
  private plantedAt: number | undefined;
  private press: number | undefined;
  private heelAt: number | undefined;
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
    shoe?: Blow,
  ) {
    const { sprite, x, y, player } = member;
    this.member = member;
    this.kind = kind;
    this.wound = ev.type === 'hurt';
    // Keep the extra weight off the heel and out of a surviving boss’s stride.
    this.holdTime = this.wound && kind === 'ram' ? 0.09 : CONTACT_TIME;
    this.side = ev.side;
    this.pony = pony;
    this.at = time;
    this.press = kind === 'shoe' ? time : shoe?.press;
    this.heelAt = shoe?.heelAt;
    this.flight =
      ev.type === 'hit' && ev.returned !== undefined ? COUNTER_FLIGHT : 0;
    this.origin = { x, y, z: sprite.zIndex, rotation: sprite.rotation };
    this.radius = Math.min(82, h * 0.43);
    this.size = { x: sprite.scale.x, y: sprite.scale.y };
    this.c = Math.cos(this.origin.rotation);
    this.s = Math.sin(this.origin.rotation);
    this.upright =
      Math.abs(this.c) >= Math.abs(this.s) !== (kind === 'pancake');
    this.flank = flank;
    this.bank = missedBank(member, ev, kind);
    const vent = ev.type === 'hit' && ev.kind === 'bellows';
    this.bellows = vent && player instanceof Player ? player : null;
    const pressure = this.wound ? 0.4 : compression(ev, this.bank);
    // A heavy chassis takes most of its blow in the joints.
    this.force = h < 180 ? pressure : pressure * 0.45;
    this.squeeze(edge);
  }

  /** Pin the far edge so the face folds inward as the heel ploughs through it. */
  private squeeze(edge: number) {
    const { member, side, flank, c, s, point } = this;
    const { sprite } = member;
    const t = ease.smoothstep(this.age / this.holdTime);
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
    this.seat(t, pressure, dx, dy, edge);
    sprite.position.set(member.x, member.y);
    sprite.scale.set(this.size.x * kx, this.size.y * ky);
    sprite.zIndex = this.wound ? 6.75 : CONTACT_DEPTH[this.contact];
    sprite.alpha = 1;
    point.x = member.x + dx;
    point.y = member.y + dy;
    member.shadow.x = member.x;
    if (this.press !== undefined)
      this.pony.strike(side, point.x, point.y, this.press, sprite, this.heelAt);
  }

  private seat(
    t: number,
    pressure: number,
    dx: number,
    dy: number,
    edge: number,
  ) {
    const { member, side } = this;
    const ram = this.kind === 'ram' || this.kind === 'repel';
    const drive = this.kind === 'pancake' ? 0 : side * pressure * this.radius;
    const contact = this.wound ? 42 - 10 * t : 46 - 8 * t;
    member.x = ram ? side * contact - dx : this.origin.x + drive;
    if (this.kind === 'shoe')
      member.x -= side * Math.max(0, side * (member.x + dx) - edge);
    member.y = ram
      ? Math.min(-40, Math.max(-74, this.origin.y + dy)) - dy
      : this.origin.y + (this.kind === 'pancake' ? pressure * this.radius : 0);
  }

  private restore() {
    const sprite = this.member.sprite;
    this.bellows?.exhale(1);
    this.member.cover?.fold(1);
    sprite.scale.copyFrom(this.size);
    sprite.zIndex = this.origin.z;
  }

  /** A second kick between draws must press the original boss pose only once. */
  replant() {
    if (!(this.member.player instanceof Headliner)) return;
    if (this.kind !== 'shoe' || !this.holding() || this.after) return;
    this.member.x = this.origin.x;
    this.member.y = this.origin.y;
    this.restore();
  }

  private bounce(elapsed: number) {
    const { member, side } = this;
    const { sprite } = member;
    const t = ease.linear(elapsed / BOUNCE);
    sprite.rotation = this.origin.rotation + side * t * 1.15;
    sprite.position.set(
      member.x + side * t * 106,
      member.y - 44 * 4 * t * (1 - t) + 18 * t,
    );
    sprite.alpha = 1 - t * t;
    member.shadow.alpha = 0.25 * sprite.alpha;
    member.shadow.x = sprite.x;
    return t >= 1;
  }

  /** A drive keeps its own compression and exit but shares the heel's depth until release. */
  get contact(): Kind {
    return this.press === undefined ? this.kind : 'shoe';
  }

  /** A drive can catch a braced actor before the first draw. Only the same planted hoof travels with it. */
  private planted(side: Side, time: number) {
    if (this.press === undefined || side !== this.side) return;
    if (this.heelAt !== undefined && time - this.heelAt > CONTACT_TIME + 1e-7)
      return;
    return this;
  }

  carryHeel(ev: Collision, time: number) {
    if (ev.type !== 'bowled' || ev.bale) return;
    return this.planted(ev.side, time);
  }

  private plantHeel(time: number) {
    if (this.press === undefined) return;
    // The drive owns the exit. The original press owns the leg and its release.
    this.heelAt ??= time - this.press > CONTACT_TIME ? time : this.press;
    if (this.kind === 'splash' && !this.planted(this.side, time))
      this.press = undefined;
  }

  /** A hitch can drain an entire hit between draws. Even that contact gets one frame. */
  advance(time: number, edge: number, span: number) {
    this.plantedAt ??= time - this.at > CONTACT_TIME ? time : this.at;
    this.plantHeel(time);
    const pinned = this.kind === 'repel' && this.holding();
    this.age = time - this.plantedAt;
    if (this.holding()) {
      this.squeeze(edge);
      // The final hold outlives the live enemy that normally moves the apron.
      const { player } = this.member;
      if (this.after && player instanceof Headliner)
        player.grinder?.belt?.fold(0);
      return false;
    }
    // Spring off the compressed rump when the surviving boss goes back to its perch.
    if (pinned) {
      this.origin.x = this.member.x;
      this.origin.y = this.member.y;
    }
    this.restore();
    if (this.after) {
      this.after();
      return true;
    }
    const elapsed = this.age - this.holdTime;
    if (this.bank) {
      this.member.sprite.zIndex = CONTACT_DEPTH.ram;
      return bankGetaway(this.member, this.bank, this.side, elapsed, span);
    }
    if (this.kind === 'ram') return this.bounce(elapsed);
    return elapsed >= RECOVER;
  }

  holding() {
    // A living thrower keeps moving. A defeated one must stay on stage until its round arrives.
    const wait = this.after ? this.flight : 0;
    return this.age <= this.holdTime + wait + 1e-7;
  }

  /** Only a defeated thrower holds for the flight after heel compression. */
  get flightAge() {
    return this.after && this.flight ? this.age - this.holdTime : undefined;
  }

  /** A flip keeps its winding even if contact held it past the crest. */
  follow(flip: boolean, planted: boolean) {
    const { member } = this;
    const { sprite } = member;
    // The target kept moving through the hold. Pay back that distance
    // over the whole release instead of piling it onto the first frame.
    const t = (this.age - CONTACT_TIME) / RECOVER;
    const catchUp = Math.min(1, (t * (CONTACT_TIME + RECOVER)) / this.age);
    member.x = this.origin.x + (member.x - this.origin.x) * catchUp;
    // A planted attacker springs vertically from the rump to its resting height.
    const rise =
      planted && this.kind === 'repel' ? ease.smoothstep(t) : catchUp;
    member.y = this.origin.y + (member.y - this.origin.y) * rise;
    const start = flip ? Math.atan2(this.s, this.c) : this.origin.rotation;
    const turn = sprite.rotation - start;
    const travel = flip ? turn : Math.atan2(Math.sin(turn), Math.cos(turn));
    sprite.rotation = start + travel * ease.outCubic(t);
    sprite.position.set(member.x, member.y);
    member.shadow.x = member.x;
  }
}

function compression(ev: Collision, bank: Runaway | null) {
  if (ev.type === 'bonk' && !ev.guarded && !bank) return 0.12;
  if (ev.type === 'clang') return 0.14;
  if (ev.type === 'bowled') return ev.bale ? 0.75 : 0.46;
  if (ev.type !== 'hit') return 0.25;
  if (ev.returned !== undefined) return 0;
  return ev.grade === 'perfect' ? 0.34 : 0.25;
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
  span = 290;
  private readonly active = new Map<number, Blow>();
  /** A successful transfer replaces the normal fling for just that ticket. */
  readonly carried = new Set<number>();

  /** The matching hit follows in this same batch, sometimes behind a cleave. */
  expect(ev: Kick) {
    this.aim = ev.d > 0 ? ev : null;
  }

  private classify(ev: Collision, surviving: boolean): Kind {
    if (ev.type === 'clang') return 'shoe';
    if (ev.type === 'bowled') return ev.bale ? 'pancake' : 'splash';
    if (ev.type !== 'hit') return surviving ? 'repel' : 'ram';
    if (!this.aim || !caughtByHoof(this.aim, ev)) return 'splash';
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
    if (this.carried.has(ev.uid)) {
      // POWER already took the unsqueezed portrait. Plant a matching earlier
      // kick on that same point without holding or deforming a second body.
      const reach = Math.min(safeToe(this.span), ev.side * member.x);
      if (reach <= 0 || ev.type !== 'hit') return;
      if (this.classify(ev, surviving) === 'shoe')
        pony.strike(ev.side, ev.side * reach, member.y, time);
      return;
    }
    // A cleaved round can hit its owner in the same swing. Keep the one
    // compression already pinned to the heel while the barrel kicks back.
    const returned = ev.type === 'hit' && ev.returned !== undefined;
    if (returned && this.held(ev.uid, 'shoe')) return;
    const existing = this.active.get(ev.uid);
    const shoe = existing?.carryHeel(ev, time);
    const kind = this.classify(ev, surviving);
    if (kind === 'shoe') existing?.replant();
    const edge = safeToe(this.span);
    const blow = new Blow(member, flank, h, pony, ev, time, kind, edge, shoe);
    this.active.set(ev.uid, blow);
  }

  /** The visible contact in lane coordinates. */
  point(uid: number) {
    return this.active.get(uid)?.point;
  }

  /** Pass the actual hold to the counter as it leaves the hoof. */
  receiving(actor: Headliner) {
    for (const blow of this.active.values())
      if (blow.member.player === actor && blow.flightAge !== undefined)
        return blow;
    return undefined;
  }

  /** Hold the actor behind the leg through compression, then hand it off to its normal exit. */
  after(uid: number, release: () => void) {
    const blow = this.active.get(uid);
    if (blow?.holding()) blow.after = release;
    else release();
  }

  /** Resolve both sides independently before the pony poses. */
  update(time: number, span: number) {
    this.span = span;
    const edge = safeToe(span);
    for (const [uid, blow] of this.active) {
      if (blow.advance(time, edge, span)) this.active.delete(uid);
    }
  }

  /** The same round can leave under a hoof, a guard or an active special. */
  held(uid: number, kind?: Kind) {
    const blow = this.active.get(uid);
    if (!blow || (kind && blow.contact !== kind)) return false;
    return blow.holding();
  }

  /** Bridge the hit to the moving mark on the far side. */
  follow(e: Enemy, member: CastMember, previous: number, time: number) {
    const flip = e.path.type === 'arc' && e.kind !== 'boss';
    this.active.get(e.uid)?.follow(flip, e.bout !== undefined);
    if (flip) member.bridgeTurn(previous, time);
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
    this.carried.clear();
  }
}
