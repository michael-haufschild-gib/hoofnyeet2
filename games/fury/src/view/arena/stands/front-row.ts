import { Container, Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryCues } from '../../../audio/player';
import { specialCharge } from '../../../sim/combat/charge';
import type { RealmId } from '../../../sim/content/realms';
import { STEP } from '../../../sim/tuning';
import { SPECIAL_COST, type SpecialAttack } from '../../../sim/types/special';
import type { FuryEvent, FuryState, Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import type { CastView } from '../../cast';
import type { TicketHolder, Remains } from '../../players/fall';
import { caughtByHoof } from '../../players/impact';
import type { BlackBelt } from '../../specials/black-belt';
import { Tread } from '../../specials/jimothy';
import { MilkChoir } from '../../specials/milk-choir';
import type { Rotor } from '../../specials/rotor';
import type { FuryStage } from '../../stage';
import type { Crowd } from '../crowd';
import { TRACKSIDE } from '../supporters';
import { Picket } from './picket';
import { FlyingPost } from './flying-post';
import { HeadOn } from './head-on';
import { RailBreak, type FullHouse } from './rail-break';

type Stage = Pick<FuryStage, 'layout' | 'back' | 'fx' | 'decor'>;
type Hit = Extract<FuryEvent, { type: 'hit' }>;

// A protected miss can be graded GOOD but has no flesh on the end of the leg.
function direct(events: readonly FuryEvent[], start: number) {
  const kick = events[start];
  if (kick?.type !== 'kick' || kick.grade === 'whiff') return undefined;
  for (let i = start + 1; i < events.length; i++) {
    const ev = events[i];
    if (ev?.type === 'kick') break;
    if (ev?.type === 'hit' && caughtByHoof(kick, ev)) return ev;
  }
  return undefined;
}

function fallen(events: readonly FuryEvent[], uid: number) {
  for (const ev of events) if (ev.type === 'kill' && ev.uid === uid) return ev;
  return undefined;
}

function windowStart(s: FuryState, events: readonly FuryEvent[]) {
  let hits = s.tally.hits;
  for (let i = 0; i < events.length; i++) if (direct(events, i)) hits--;
  return hits;
}

function rank(row: Picket[], side: Side) {
  let next = 0;
  for (const p of row) if (p.side === side) next++;
  return next;
}

function returned(ev: FuryEvent, uid: number) {
  if (ev.type === 'hit') return ev.returned === uid;
  return ev.type === 'kill' && ev.cause === 'return';
}

/** In play the receipt owns the original five. A checkpoint needs only the banked count. */
export class FrontRow {
  private readonly stand = new Container({ label: 'front row' });
  private readonly stage: Stage;
  private readonly art: FuryArt;
  private readonly crowd: Crowd;
  private readonly act: RailBreak;
  private readonly twins: HeadOn;
  private readonly tread: Tread;
  private readonly choir: MilkChoir;
  private readonly pool: Picket[] = [];
  private readonly posts: Partial<Record<Side, FlyingPost>> = {};
  private row: Picket[] = [];
  private held: FullHouse | null = null;
  private rail = Texture.EMPTY;
  private bowAt = -9;

  constructor(
    stage: Stage,
    art: FuryArt,
    crowd: Crowd,
    cues: Pick<FuryCues, 'play'>,
    cast: Pick<CastView, 'target'>,
  ) {
    this.stage = stage;
    this.art = art;
    this.crowd = crowd;
    stage.back.addChild(this.stand);
    this.act = new RailBreak(this.stand, stage.fx, art);
    this.twins = new HeadOn(stage.fx, art);
    this.tread = new Tread(stage.decor, cues);
    this.choir = new MilkChoir(stage, art, cues, cast);
  }

  private spare() {
    for (const p of this.pool) if (!p.view.visible) return p;
    const p = new Picket(this.art);
    this.pool.push(p);
    this.stand.addChild(p.view);
    return p;
  }

  /** Put the old cast away before their sheet can be let go. The new crowd brings the luggage. */
  arrive(s: FuryState, id: RealmId) {
    this.twins.clear();
    this.tread.clear();
    this.choir.clear();
    this.posts[-1]?.clear();
    this.posts[1]?.clear();
    this.act.clear();
    for (const p of this.pool) if (p.view.visible) p.clear();
    this.held = null;
    this.row.length = 0;
    this.rail = this.art.rail(id, 128);
    this.bowAt = s.time;
    const count = specialCharge(s);
    const fans = TRACKSIDE[id].crowd;
    for (let i = 0; i < count; i++) {
      const p = this.spare();
      const side = i % 2 === 0 ? -1 : 1;
      const fan = fans[i % fans.length] ?? { fan: 'cowFan' };
      p.seat(side, this.rail, s.time);
      p.carry(
        'fan' in fan ? this.art.fan(fan.fan) : this.art.actor(fan.actor),
        rank(this.row, side),
      );
      this.row.push(p);
      p.pose(this.stage.layout, s.time, 0, 0, 0);
    }
  }

  /** Only the primary target's ordinary flight can hand its rig over to a ticket. */
  follow(uid: number, body: TicketHolder) {
    for (const p of this.pool) if (p.view.visible) p.load.follow(uid, body);
  }

  /** A paired take-off and a paid drive each intercept only the actors they booked. */
  carry(uid: number, remains: Remains) {
    const flyer = this.twins.take(uid, remains);
    if (flyer) {
      this.follow(uid, flyer);
      return true;
    }
    return (
      this.tread.take(uid, remains) ||
      this.choir.take(uid, remains) ||
      this.posts[-1]?.take(uid, remains) ||
      this.posts[1]?.take(uid, remains) ||
      false
    );
  }

  private drive(
    ev: FuryEvent | undefined,
    time: number,
    events: readonly FuryEvent[],
  ) {
    if (!ev) return;
    if (ev.type === 'bowled') {
      const post = this.posts[ev.side];
      if (post) post.fold(ev, time, fallen(events, ev.uid)?.cause === 'drive');
      return;
    }
    if (ev.type !== 'launch' || ev.kind !== 'drive') return;
    const victim = fallen(events, ev.uid);
    if (victim?.cause !== 'special') return;
    const post = (this.posts[ev.side] ??= new FlyingPost(
      this.stage.fx,
      this.art,
    ));
    post.launch(this.rail, victim, time);
  }

  /** The third miss rattles the stand without advancing a single ticket. */
  rattle(time: number, side: Side) {
    this.crowd.whip(time, side);
    for (const p of this.row) if (p.side === side) p.whip(time);
    if (this.held)
      for (const p of this.held.row) if (p.side === side) p.whip(time);
  }

  /** The mill replaces one paid post. The other lane still has its own drive. */
  wheel(side: Side, uid: number) {
    return this.posts[side]?.wheel(uid) ?? null;
  }

  private earn(time: number, hit: Hit, events: readonly FuryEvent[]) {
    const side = hit.side;
    const dead = fallen(events, hit.uid);
    if (dead) this.twins.book(time, dead);
    const open = this.row.length < SPECIAL_COST;
    for (const p of this.row) if (p.side === side) p.jolt(time, open);
    if (!open) {
      const x =
        (0.45 + 0.35 * Math.abs(Math.sin(time * 7))) * this.stage.layout.span;
      this.crowd.knock(side * x, side);
      return;
    }
    const p = this.spare();
    p.seat(side, this.rail, time);
    p.load.ticket(hit, dead, time);
    p.pose(this.stage.layout, time, 0, 0, 0);
    this.row.unshift(p);
    if (this.row.length === SPECIAL_COST) this.bowAt = time;
  }

  private reserve(move: SpecialAttack) {
    this.act.clear();
    this.held = {
      row: this.row,
      atHit: move.atHit,
      id: move.id,
      started: move.startTick * STEP,
    };
    this.row = [];
  }

  private recover(time: number, house: FullHouse) {
    for (const p of house.row) {
      if (this.row.length === SPECIAL_COST) p.clear();
      else {
        p.retrieve(time, rank(this.row, p.side));
        this.row.push(p);
      }
    }
    this.bowAt = time;
    this.held = null;
  }

  private settle(s: FuryState, events: readonly FuryEvent[]) {
    const house = this.held;
    if (!house || house.atHit !== s.tally.lastSpecial?.atHit) return;
    let side: Side | null = null;
    for (const ev of events)
      if (ev.type === 'bonk' && ev.guarded === 'saved') side = ev.side;
    if (house.id === 'quake' && !side) this.crowd.uproot(s.time);
    this.act.spend(house, s.time, side);
    this.held = null;
  }

  /** The returned shot can hit either a boss or an ordinary thrower. */
  private spit(events: readonly FuryEvent[]) {
    let round: Extract<FuryEvent, { type: 'kill' }> | undefined;
    for (const ev of events) {
      if (ev.type === 'kill' && ev.kind === 'shot') round = ev;
      if (round && returned(ev, round.uid))
        return this.act.belch(round.side, this.art.actor(round.actor));
    }
  }

  private kicks(
    s: FuryState,
    events: readonly FuryEvent[],
    launch: SpecialAttack | null,
  ) {
    let hits = launch ? windowStart(s, events) : 0;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      this.drive(ev, s.time, events);
      if (ev?.type === 'kick' || ev?.type === 'super')
        this.act.fling(s.time, ev.side);
      const hit = direct(events, i);
      if (!hit) continue;
      if (launch?.atHit === hits) this.reserve(launch);
      this.earn(s.time, hit, events);
      hits++;
    }
  }

  /** The fire event comes after both legs. The receipt fixes which side of the press each kick was on. */
  read(s: FuryState, events: readonly FuryEvent[]) {
    const move = s.meter.special;
    const launch = move?.startTick === s.step ? move : null;
    const cover = move ?? s.meter.guard;
    if (this.held && (launch || this.held.atHit !== cover?.atHit))
      this.recover(s.time, this.held);
    if (!events.length) return;
    this.kicks(s, events, launch);
    if (launch && !this.held) this.reserve(launch);
    this.settle(s, events);
    if (move?.id === 'bovine') this.choir.read(events, s, launch !== null);
    if (move?.id === 'dung') {
      this.spit(events);
      this.tread.read(events, s.time, launch !== null);
    }
  }

  /** The stand moves with the crowd. Loose bodies follow their special's blades or jaws. */
  pose(time: number, scroll: number, rotor: Rotor, duel: BlackBelt) {
    const layout = this.stage.layout;
    const collision = this.twins.pose(time, layout);
    const bow =
      this.row.length === SPECIAL_COST
        ? ease.outBack((time - this.bowAt) / 0.24)
        : 0;
    this.crowd.brace(bow);
    for (const p of this.row)
      if (p.pose(layout, time, bow, 0, scroll)) this.crowd.cheer(p.view.x);
    if (this.held) {
      const raised = ease.smoothstep((time - this.held.started) / 0.22);
      for (const p of this.held.row) p.pose(layout, time, 1, raised, scroll);
    }
    this.act.pose(time, layout.span, rotor, duel);
    this.tread.pose(time, layout.span);
    this.choir.pose(time, layout.span);
    this.posts[-1]?.pose(time, layout.span);
    this.posts[1]?.pose(time, layout.span);
    return collision;
  }
}
