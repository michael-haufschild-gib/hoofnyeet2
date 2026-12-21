import { circuitLength } from '../sim/content/worlds';
import { type Container, GraphicsContext, type PointData } from 'pixi.js';
import type { FuryCues } from '../audio/player';
import { plusOneAt } from '../sim/content/realms';
import type { Enemy, FuryEvent, FuryState, Side } from '../sim/types/types';
import type { FuryArt } from './art';
import { FlumeDive } from './flume/swim';
import type { Signal, Tier } from '../../../../packages/core/src/index';
import { shoveDone } from '../sim/combat/paths';
import { HatSpot, TinHats } from './gear/tinhats';
import { Torches } from './gear/torches';
import { CONTACT_TIME, winningDelay } from './pony/strike';
import { COUNTER_FLIGHT } from './headliners/counter';
import { Headliner, armouredRound } from './headliners/headliner';
import { alignBowl, borrowedFace, fallen, type Remains } from './players/fall';
import { Blows, type Collision } from './players/impact';
import { CastMember } from './players/member';
import { Player } from './players/player';
import { leadsLane } from './players/runway';
import { Soapbox } from './players/soapbox';
import { Tethers } from './players/tethers';
import type { PonyView } from './pony-view';
import { CrushTreads } from './riders/crush';
import { MountedMob } from './riders/mob';

type Spill = Extract<FuryEvent, { type: 'scatter' }>;

/** The helmet worn by attackers that machines and blasts cannot kill. */
export const TIN_HAT = '/art/sprites/helmet.webp';

/** Kinds that do not catch fire when the whole level is flammable. */
const FIREPROOF: readonly Enemy['kind'][] = ['boss', 'vip', 'shot', 'pinata'];

/** Sprites for everyone the simulation currently has in play. */
export class CastView {
  readonly blows = new Blows();
  readonly soapbox = new Soapbox();
  private impactTime = 0;
  private readonly members = new Map<number, CastMember>();
  private readonly seen = new Set<number>();
  private readonly lit = new Set<number>();
  private readonly helmeted = new Set<number>();
  private readonly cap = new HatSpot();
  private readonly layer: Container;
  private readonly shadows: Container;
  private readonly shade = new GraphicsContext();
  private readonly art: FuryArt;
  private readonly tethers = new Tethers();
  private readonly torches: Torches;
  readonly tins: TinHats;
  private readonly gangs: MountedMob;
  private readonly treads = new CrushTreads();
  private readonly pending = new Map<number, Spill>();
  private readonly cues?: Pick<FuryCues, 'play'>;
  private knocked = -1;
  motion: PonyView['motion'] = 'full';
  dive: FlumeDive | null = null;

  constructor(
    layer: Container,
    shadows: Container,
    art: FuryArt,
    cues?: Pick<FuryCues, 'play'>,
  ) {
    this.cues = cues;
    this.layer = layer;
    this.shadows = shadows;
    shadows.once('destroyed', () => this.shade.destroy());
    this.art = art;
    this.torches = new Torches(layer);
    this.tins = new TinHats(layer, art.get(TIN_HAT));
    this.gangs = new MountedMob(art, layer);
  }

  /** Only the flume needs paddles, breath and buoyant exits. */
  submerge(quality: Pick<Signal<Tier>, 'get'>) {
    this.dive ??= new FlumeDive(this.layer, this.art, quality, this.cues);
  }

  private join(s: FuryState, e: Enemy, held?: Player): CastMember {
    const prior = this.members.get(e.uid);
    if (prior?.actor === e.actor) return prior;
    // A discharged spring keeps its ticket for the catch on the far side.
    const rider = prior?.pitch?.take()?.part;
    if (prior) this.drop(e.uid);
    const undead =
      e.kind === 'boss' && e.actor === plusOneAt(s.route, s.stop)?.actor;
    const { art, shade } = this;
    const member = new CastMember(art, s, e, undead, rider ?? held, shade);
    if (member.player instanceof Player) member.player.setMotion(this.motion);
    if (rider) member.release = { x: rider.view.x, y: rider.view.y };
    this.layer.addChild(member.sprite);
    this.shadows.addChild(member.shadow);
    this.members.set(e.uid, member);
    return member;
  }

  /** Move the round from the throwing joint to the live lob on its launch tick. */
  fire(s: FuryState, owner: number, uid: number) {
    const e = s.enemies.find((candidate) => candidate.uid === owner);
    const actor = this.members.get(owner)?.player;
    if (actor instanceof Headliner) {
      this.tins.launch(owner, uid);
      return actor.fire(s.time);
    }
    if (!e || e.kind !== 'thrower') return;
    const shot = s.enemies.find((candidate) => candidate.uid === uid);
    if (!shot) return;
    const member = this.join(s, e);
    const pin = member.pitch?.fire(e, shot.born, member.lane);
    if (!pin) return;
    const round = this.join(s, shot, pin.part);
    round.release = {
      x: pin.x - shot.x,
      y: pin.y - round.lane + shot.y + round.def.h * 0.47,
    };
    round.x = pin.x;
    round.y = pin.y;
  }

  /** The first tenth of a second still belongs to the releasing hand. */
  atMuzzle(uid: number, step: number) {
    return step <= (this.members.get(uid)?.lob?.through ?? -1);
  }

  /** Hand the exact moving projectile to the impact, including a spinning Sun. */
  intercept(uid: number) {
    const m = this.members.get(uid);
    if (!m?.lob) return null;
    this.withdraw(uid, m);
    return { shot: m.sprite, owner: this.members.get(m.lob.owner)?.player };
  }

  /** A fast round can already meet a shoe before the next draw. */
  enter(s: FuryState, uid: number, span: number) {
    const e = s.enemies.find((n) => n.uid === uid);
    if (!e) return;
    const member = this.join(s, e);
    member.place(s, e, s.time, span);
    if (e.riders) this.gangs.place(e, s.stop, member, s.time, span);
  }

  /** A collision between draws needs one visible frame of the whole stack crumpling. */
  scatter(ev: Spill, time: number) {
    const { uid, count, side, clean } = ev;
    if (!this.blows.held(uid))
      return this.gangs.scatter(uid, count, side, time, clean);
    const queued = this.pending.get(uid);
    this.pending.set(
      uid,
      queued
        ? { ...ev, count: count + queued.count, clean: clean || queued.clean }
        : ev,
    );
  }

  private unstack(uid: number) {
    const ev = this.pending.get(uid);
    if (!ev) return;
    this.pending.delete(uid);
    this.gangs.scatter(uid, ev.count, ev.side, this.impactTime, ev.clean);
  }

  /** A surviving leader and its last passenger resume marching together after the hold. */
  private releaseRiders() {
    if (!this.pending.size) return;
    for (const uid of this.pending.keys())
      if (!this.blows.held(uid)) this.unstack(uid);
  }

  /** The time of airborne reactions keeps advancing after the last blow kills the pony. */
  get impactClock() {
    return this.impactTime;
  }

  private recoil(actor: Headliner, time: number, uid?: number) {
    if (uid === undefined) return actor.hit(time, 'hoof');
    const round = this.members.get(uid);
    if (round) round.recipient = actor;
    const wait = round ? CONTACT_TIME + COUNTER_FLIGHT : 0;
    actor.hit(time + wait, 'return');
  }

  /** Keep the actor on the strike line until the toe springs back. */
  contact(pony: PonyView, s: FuryState, ev: Collision) {
    const member = this.members.get(ev.uid);
    if (!member) return;
    if (member.player instanceof Headliner && ev.type === 'hit')
      this.recoil(member.player, s.time, ev.returned);
    if (ev.type === 'hit' && ev.kind === 'pinata') member.catchBank(s);
    if (ev.type === 'bowled' && s.stop >= 40 && !ev.bale)
      alignBowl(member, ev, this.blows.span);
    const returned = ev.type === 'hit' && ev.returned !== undefined;
    const flank = member.flank(ev.side, returned);
    const survivor =
      ev.type !== 'hit' && s.enemies.some((e) => e.uid === ev.uid);
    this.blows.land(member, flank, member.def.h, pony, ev, s.time, survivor);
    this.dive?.hit(ev, this.blows.point(ev.uid), s.time);
  }

  /**
   * Matches the sprites to the simulation, each attacker drawn where it
   * stands at `time` (sampleEnemy): the frame's render time, up to a step
   * past the sim's, so attackers move on every display frame, also on one
   * that steps no tick. `dt` is the time the frame stepped, which loose helmets run on.
   */
  update(s: FuryState, time: number, dt: number, span: number, room = 0) {
    // Death freezes the field. Impacts already in flight must still release their victims.
    this.impactTime =
      s.phase === 'dead'
        ? Math.max(s.time, this.impactTime + dt)
        : s.time - winningDelay(s);
    const drawTime = s.phase === 'dead' ? this.impactTime : time;
    this.dive?.begin(s.phase, drawTime, span);
    this.blows.update(this.impactTime, span);
    this.dive?.settle(this.blows);
    this.releaseRiders();
    const { seen, layer, art, members } = this;
    seen.clear();
    this.lit.clear();
    this.helmeted.clear();
    this.treads.begin(s);
    const burning = s.muts.includes('volatile');
    const left = leadsLane(s, -1);
    const right = leadsLane(s, 1);
    this.soapbox.begin();
    for (const e of s.enemies) {
      seen.add(e.uid);
      const first = e === left || e === right;
      const member = this.pose(s, e, time, span, first, room);
      if (burning && !FIREPROOF.includes(e.kind)) this.ignite(e, member);
      this.dress(s, e, member, span);
      if (first) this.soapbox.approach(layer, s, e, member, time, span);
    }
    this.removeMissing();
    this.gangs.update(this.impactTime, span);
    if (s.stop >= circuitLength(s.route))
      this.tethers.update(art, layer, members, s.enemies, span, time);
    this.treads.finish();
    this.torches.update(time, this.lit);
    this.tins.update(this.helmeted, dt);
  }

  private pose(
    s: FuryState,
    e: Enemy,
    time: number,
    span: number,
    first: boolean,
    room: number,
  ) {
    const held = this.blows.held(e.uid) ? this.members.get(e.uid) : null;
    if (held) {
      held.pitch?.grip?.flail(time * 2.2);
      return held;
    }
    const member = this.join(s, e);
    const previous = member.sprite.rotation;
    const struck = member.place(s, e, time, span, first, room);
    this.dive?.paddle(member, e, s.mods.reach);
    if (struck && Math.abs(member.x) < span && time - this.knocked > 0.18) {
      this.knocked = time;
      this.cues?.play('lid-knock');
    }
    this.blows.follow(e, member, previous, time);
    if (e.riders) this.gangs.place(e, s.stop, member, time, span);
    return member;
  }

  private dress(s: FuryState, e: Enemy, m: CastMember, span: number) {
    const { cap, tins, helmeted } = this;
    const crush = this.treads.press(this.layer, s, e, m, span);
    if (e.hard) {
      helmeted.add(e.uid);
      m.seat(e, this.layer, cap, span);
      tins.hold(e.uid, cap, e.shove ? shoveDone(e.shove, this.impactTime) : 1);
      tins.mark(s, e, crush);
    }
    const boss = m.player;
    if (!(boss instanceof Headliner)) return;
    boss.costume.play(e, this.impactTime, span, this.motion);
    boss.grinder?.haul(this.shadows, s, boss, e, span);
    boss.lowerGate(s, e, s.time, span, this.art);
    if (!armouredRound(s, e)) return;
    const load = boss.seatLoad(this.layer, e.side, cap);
    if (load > 0) helmeted.add(tins.load(e.uid, cap, load));
  }

  private ignite(e: Enemy, member: CastMember) {
    this.lit.add(e.uid);
    const tall = member.def.h * e.size;
    const top = member.y - tall * 0.2;
    // A linked pair's fire sits behind the rope so it never hides the connection.
    const lane = e.link === undefined ? member.sprite.zIndex : -1;
    this.torches.hold(e.uid, member.x, top, tall, lane);
  }

  private removeMissing() {
    for (const uid of this.members.keys())
      if (!this.seen.has(uid) && !this.blows.busy(uid)) this.drop(uid);
  }

  private withdraw(uid: number, member: CastMember) {
    this.unstack(uid);
    this.gangs.drop(uid);
    this.blows.forget(uid);
    this.members.delete(uid);
    member.sprite.removeFromParent();
    member.shadow.destroy();
  }

  private drop(uid: number) {
    const member = this.members.get(uid);
    if (!member) return;
    this.withdraw(uid, member);
    member.sprite.destroy();
  }

  /** A perched headliner fills its wing up to the eyebrows, including during the hit hold. */
  fillsWing(side: Side) {
    for (const { x, player } of this.members.values())
      if (x * side > 0 && player instanceof Headliner) return true;
    return false;
  }

  /** Keep a first-tour flying prop attached to the posed headliner through a contact hold. */
  readonly headliner = (uid: number) => {
    const player = this.members.get(uid)?.player;
    return player instanceof Headliner ? player.view : null;
  };

  /** A command can catch a round before this frame draws it. */
  portrait(s: FuryState, ev: Pick<Enemy, 'uid' | 'actor'>) {
    const body = this.members.get(ev.uid)?.player;
    return borrowedFace(this.art, ev.actor, body, s);
  }

  /** Snapshot a painted opponent, or borrow its position for the current draw only. */
  where(uid: number, live = false): (PointData & { h: number }) | null {
    const m = this.members.get(uid);
    return m && !live ? { x: m.x, y: m.y, h: m.h } : (m ?? null);
  }

  /** Keep a PERFECT above the whole counter as it flies from shoe to beak. */
  callout(uid: number) {
    const member = this.members.get(uid);
    if (!member) return null;
    if (member.actor === 'tomato' && member.sprite.getChildByLabel('broccoli'))
      return -352;
    return member.y - member.def.h * 0.6;
  }

  /** Locate the same painted joint as a kick while the weapon tracks it. */
  target(uid: number, side: Side, layer: Container, out: PointData) {
    const member = this.members.get(uid);
    if (!member) return false;
    const local = member.flank(side);
    out.x = local.x + member.sprite.pivot.x;
    out.y = local.y + member.sprite.pivot.y;
    layer.toLocal(out, member.sprite, out);
    return true;
  }

  /** Bosses reach their mark long before the corresponding airborne path lands. @hot */
  outside(uid: number, span: number) {
    const member = this.members.get(uid);
    return member !== undefined && Math.abs(member.x) > span;
  }

  /** Peel the moving load off its porter before the corpse changes layers. */
  handOver(uid: number) {
    return this.members.get(uid)?.pitch?.take() ?? null;
  }

  /** Pass an actor to the short-lived effects layer, preserving the running pose. */
  release(uid: number) {
    const member = this.members.get(uid);
    if (!member || !(member.player instanceof Player)) return null;
    this.withdraw(uid, member);
    return member.player;
  }

  /** A headliner takes a final bow with its joints still moving. */
  depart(uid: number) {
    const member = this.members.get(uid);
    if (!member || !(member.player instanceof Headliner)) return null;
    member.player.costume.settle();
    this.withdraw(uid, member);
    // Boss depth belongs to the fighting lane. The judges own the front of the effects layer.
    member.sprite.zIndex = 0;
    return member.player;
  }

  /** Removes an attacker's sprite and returns what the gore needs of it. */
  take(uid: number, tumble = false): Remains | null {
    const member = this.members.get(uid);
    if (!member) return null;
    const remains = fallen(member, this.art, this.blows.busy(uid), tumble);
    if (member.recipient) remains.recipient = member.recipient;
    if (remains.player) this.release(uid);
    else this.drop(uid);
    return remains;
  }

  /** Clears the stage between worlds. */
  clear() {
    this.knocked = -1;
    this.impactTime = 0;
    this.pending.clear();
    this.dive?.dispose();
    this.dive = null;
    this.gangs.clear();
    this.treads.clear();
    this.soapbox.clear();
    this.blows.clear();
    for (const uid of this.members.keys()) this.drop(uid);
    this.tins.clear();
    this.tethers.clear();
  }
}
