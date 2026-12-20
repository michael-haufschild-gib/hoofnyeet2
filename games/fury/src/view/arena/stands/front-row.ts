import { bankedAttack } from '../../specials/bank';
import { Container } from 'pixi.js';
import type { FuryCues } from '../../../audio/player';
import { specialCharge } from '../../../sim/combat/charge';
import { fanMail } from '../../../sim/types/footwork';
import { STEP } from '../../../sim/tuning';
import { SPECIAL_TEETH, type SpecialAttack } from '../../../sim/types/special';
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
import { FanMail } from './fan-mail';
import { Rebound } from './rebound';
import { BodyDrive } from './body-drive';
import { HeadOn } from './head-on';
import { Volley, type FullHouse } from './volley';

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

function guardedSide(events: readonly FuryEvent[]) {
  for (const ev of events)
    if (ev.type === 'bonk' && ev.guarded === 'saved') return ev.side;
  return null;
}

function windowStart(s: FuryState, events: readonly FuryEvent[]) {
  let hits = s.tally.hits;
  for (let i = 0; i < events.length; i++) if (direct(events, i)) hits--;
  return hits;
}

function returned(ev: FuryEvent, uid: number) {
  if (ev.type === 'hit') return ev.returned === uid;
  return ev.type === 'kill' && ev.cause === 'return';
}

/** Direct hits feed special attacks. A fresh performance can recruit one volunteer. */
export class FrontRow {
  private readonly stand = new Container({ label: 'front row' });
  private readonly stage: Stage;
  private readonly art: FuryArt;
  private readonly crowd: Crowd;
  private readonly act: Volley;
  private readonly cast: Pick<CastView, 'portrait'>;
  private readonly twins: HeadOn;
  private readonly tread: Tread;
  private readonly choir: MilkChoir;
  private readonly pool: Rebound[] = [];
  private readonly drives: Partial<Record<Side, BodyDrive>> = {};
  private mail?: FanMail;
  private row: Rebound[] = [];
  private held: FullHouse | null = null;

  constructor(
    stage: Stage,
    art: FuryArt,
    crowd: Crowd,
    cues: Pick<FuryCues, 'play'>,
    cast: Pick<CastView, 'target' | 'portrait'>,
  ) {
    this.stage = stage;
    this.art = art;
    this.cast = cast;
    this.crowd = crowd;
    stage.back.addChild(this.stand);
    this.act = new Volley(this.stand, stage.fx, art);
    this.twins = new HeadOn(stage.fx, art);
    this.tread = new Tread(stage.decor, cues);
    this.choir = new MilkChoir(stage, art, cues, cast);
  }

  private spare() {
    for (const p of this.pool) if (!p.busy) return p;
    const p = new Rebound(this.art);
    this.pool.push(p);
    return p;
  }

  /** Old costumes may use sheets that leave with the previous world. */
  clear() {
    this.mail?.clear();
    this.twins.clear();
    this.tread.clear();
    this.choir.clear();
    this.drives[-1]?.clear();
    this.drives[1]?.clear();
    this.act.clear();
    for (const p of this.pool) if (p.busy) p.clear();
    this.held = null;
    this.row.length = 0;
  }

  private support(s: FuryState, events?: readonly FuryEvent[]) {
    const count = fanMail(s);
    if (count) this.mail ??= new FanMail(this.stage.decor, this.art);
    this.mail?.read(s, count, events);
  }

  /** Carry charge across a checkpoint without carrying the last world's cast. */
  arrive(s: FuryState) {
    this.clear();
    this.support(s);
    const count = Math.min(SPECIAL_TEETH, specialCharge(s));
    for (let i = 0; i < count; i++) {
      const p = this.spare();
      p.bank(i % 2 === 0 ? -1 : 1);
      this.row.push(p);
    }
  }

  /** Only the primary target's ordinary flight can hand its rig over to a ticket. */
  follow(uid: number, body: TicketHolder) {
    for (const p of this.pool) if (p.busy) p.follow(uid, body);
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
      this.drives[-1]?.take(uid, remains) ||
      this.drives[1]?.take(uid, remains) ||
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
      const drive = this.drives[ev.side];
      if (drive)
        drive.fold(ev, time, fallen(events, ev.uid)?.cause === 'drive');
      return;
    }
    if (ev.type !== 'launch' || ev.kind !== 'drive') return;
    const victim = fallen(events, ev.uid);
    if (victim?.cause !== 'special') return;
    const drive = (this.drives[ev.side] ??= new BodyDrive(
      this.stage.fx,
      this.art,
    ));
    drive.launch(victim, time);
  }

  /** The mill can take one paid drive. The other lane keeps its own. */
  wheel(side: Side, uid: number) {
    return this.drives[side]?.wheel(uid) ?? null;
  }

  private earn(s: FuryState, hit: Hit, events: readonly FuryEvent[]) {
    const side = hit.side;
    const dead = fallen(events, hit.uid);
    if (dead) this.twins.book(s.time, dead);
    this.crowd.cheer(hit.x);
    if (this.row.length >= SPECIAL_TEETH) return;
    const p = this.spare();
    const shell =
      dead?.kind === 'shot' ? this.cast.portrait(s, dead) : undefined;
    p.bank(side, hit, dead, shell);
    this.row.unshift(p);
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

  private recover(house: FullHouse) {
    for (const p of house.row) {
      if (this.row.length === SPECIAL_TEETH) p.clear();
      else this.row.push(p);
    }
    this.held = null;
  }

  private settle(s: FuryState, events: readonly FuryEvent[]) {
    const house = this.held;
    if (!house || house.atHit !== s.tally.lastSpecial?.atHit) return;
    const side = guardedSide(events);
    if (house.id === 'quake' && !side) this.crowd.recoil(s.time);
    if (house.id === 'copter' || house.id === 'dung' || side)
      this.act.spend(house, s.time, side, this.stage.layout.span);
    else for (const p of house.row) p.clear();
    this.held = null;
  }

  /** The returned shot can hit either a boss or an ordinary thrower. */
  private spit(s: FuryState, events: readonly FuryEvent[]) {
    let round: Extract<FuryEvent, { type: 'kill' }> | undefined;
    for (const ev of events) {
      if (ev.type === 'kill' && ev.kind === 'shot') round = ev;
      if (round && returned(ev, round.uid))
        return this.act.belch(round.side, this.cast.portrait(s, round));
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
      this.earn(s, hit, events);
      hits++;
    }
  }

  private coveredBy(s: FuryState) {
    const cover = s.meter.special ?? s.meter.guard;
    return cover?.footwork ? undefined : cover?.atHit;
  }

  /** The fire event comes after both legs. The receipt fixes which side of the press each kick was on. */
  read(s: FuryState, events: readonly FuryEvent[]) {
    this.support(s, events);
    const move = bankedAttack(s);
    const launch = move?.startTick === s.step ? move : null;
    if (this.held && (launch || this.held.atHit !== this.coveredBy(s)))
      this.recover(this.held);
    if (!events.length) return;
    this.kicks(s, events, launch);
    if (launch && !this.held) this.reserve(launch);
    this.settle(s, events);
    if (move?.id === 'bovine') this.choir.read(events, s, launch !== null);
    if (move?.id === 'dung') {
      this.spit(s, events);
      this.tread.read(events, s.time, launch !== null);
    }
  }

  /** Only the paid volley follows the blades and jaws. */
  pose(time: number, rotor: Rotor, duel: BlackBelt) {
    const layout = this.stage.layout;
    this.mail?.pose(time, layout);
    const collision = this.twins.pose(time, layout);
    this.act.pose(time, layout.span, rotor, duel);
    this.tread.pose(time, layout.span);
    this.choir.pose(time, layout.span);
    this.drives[-1]?.pose(time, layout.span);
    this.drives[1]?.pose(time, layout.span);
    return collision;
  }
}
