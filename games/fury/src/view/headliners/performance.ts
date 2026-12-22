import {
  createPose,
  playClip,
  sample,
  solveSocket,
  solveWorld,
  type Rig,
  type Skin,
  type Track,
} from '../../../../../packages/rig/src/index';
import { openingTurn, turnPortion } from '../../overture';
import { PERCH } from '../../sim/combat/blast';
import { BARREL_LIFT, SWEEP_TIME } from '../../sim/combat/supers';
import { sampleEnemy, type EnemyPlacement } from '../../sim/combat/paths';
import { bossAct, type BossActor } from '../../sim/content/bosses';
import { bossAmmo } from '../../sim/content/realms';
import { actorDef } from '../../sim/content/roster';
import { STRIKE } from '../../sim/tuning';
import type { Enemy, FuryState, Side } from '../../sim/types/types';
import { headlinerAct } from './acts';
import { bankHeadliner } from './bank';
import { FarmClaim } from './claim';

const RELEASE = 0.65;
const DASH = 0.32;
const WINDUP = 0.22;
const RECOVERY = 0.18;

function unit(x: number) {
  return Math.min(1, Math.max(0, x));
}

function slide(x: number) {
  const t = unit(x);
  return t * t * (3 - 2 * t);
}

/** Direct strikes knock a part loose. A return, blast or backfire throws it outright. */
export type HeadlinerHit = 'hoof' | 'return' | 'backfire' | 'blast';

/**
 * Idle plays under three actions sampled on their own clocks. A parked pose
 * and a pose drawn every tick arrive at the same release and charge. The
 * actor does not decide whether a shot fired, or whether it got hit.
 */
export class HeadlinerPerformance {
  readonly rig: Rig;
  readonly claim?: FarmClaim;
  readonly skin: Skin;
  private readonly front: Side;
  private readonly period: number;
  private readonly height: number;
  private readonly inset: number;
  private readonly doubleBarrel: boolean;
  readonly shotHeight: number;
  readonly shotFace;
  readonly pose;
  private readonly tracks: Track[] = [];
  private readonly idle = playClip(this.tracks, 0, 'idle', { loop: true });
  private readonly wear = playClip(this.tracks, 1, 'wear', { loop: true });
  private readonly pitch = playClip(this.tracks, 2, 'pitch');
  private readonly rush = playClip(this.tracks, 3, 'charge');
  private readonly recoil = playClip(this.tracks, 4, 'struck');
  private readonly debut: Track | null;
  private readonly perch?: Track;
  private readonly guest: boolean;
  private readonly placement: EnemyPlacement = { side: 1, x: 0, y: 0, d: 0 };
  private readonly matrix = { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };
  private readonly pin = new Float64Array(6);
  private turn = 0;
  private readonly airborneAim = { x: 0, y: 0 };
  private fired = -10;
  private struck = -10;
  private health = 0;
  private signalled = false;
  readonly contact = { x: 0, y: 0 };
  private readonly grip = { x: 0, y: 0 };
  /** Relative to a grounded actor, positive y towards the dirt. */
  readonly muzzle = { x: 0, y: 0 };
  /** Visibility of the next round as it emerges from the hand. */
  loaded = 0;
  /** Only the Blue Bastard carries his second round through the first recoil. */
  readonly coffin?: { rise: number; shove: number; helmet: number };
  /** Progress along the first arc. Later perch swaps never replay a debut. */
  entrance = 1;

  constructor(actor: BossActor, guest = false) {
    this.guest = guest;
    const { rig, skin, front, period } = headlinerAct(actor);
    const ammo = actorDef(bossAmmo(actor));
    const { muzzle, second } = bossAct(actor);
    this.shotFace = ammo.face;
    this.shotHeight = ammo.h * (actor === 'sun' ? 0.3 : 1);
    this.height = muzzle.height + this.shotHeight * 0.47;
    this.inset = muzzle.inset;
    this.doubleBarrel = second !== undefined;
    this.rig = rig;
    this.skin = skin;
    this.front = front;
    this.period = period;
    this.pose = createPose(rig);
    if (actor === 'blueSun') this.coffin = { rise: 0, shove: 0, helmet: 0 };
    if (actor === 'brenda') this.claim = new FarmClaim(rig);
    this.wear.additive = true;
    this.pitch.additive = true;
    this.rush.additive = true;
    this.recoil.additive = true;
    this.debut = rig.clips.has('entrance')
      ? playClip(this.tracks, 5, 'entrance')
      : null;
    if (this.debut) this.debut.additive = true;
    if (rig.clips.has('perch')) {
      this.perch = playClip(this.tracks, 6, 'perch', { loop: true });
      this.perch.additive = true;
    }
    this.recoil.alpha = 0;
  }

  /** Starts recoil on a real release even if two shots share one barrel. */
  fire(time: number) {
    this.fired = time;
    this.loaded = 0;
  }

  /** Plays the reaction over whichever part of the action took the blow. */
  hit(time: number, kind: HeadlinerHit) {
    if (kind === 'return') this.claim?.counter(time);
    this.struck = time;
    this.signalled = true;
    this.recoil.alpha = kind === 'hoof' ? 0.74 : 1;
    if (kind === 'backfire') this.fire(time);
  }

  private orient(e: Enemy, time: number) {
    const place = sampleEnemy(e, time, this.placement);
    const mirror = this.front === place.side ? -1 : 1;
    const arc = e.path;
    let theta = 0;
    let x = mirror;
    this.turn = 0;
    if (arc.type === 'arc' && this.entrance === 1) {
      const t = unit((time - arc.at) / arc.span);
      if (arc.from * arc.to < 0 && t > 0 && t < 1) {
        this.turn = Math.sign(arc.from) * t;
        x = 1;
      } else theta = Math.sign(arc.from) * Math.sin(t * Math.PI * 2) * 0.22;
    }
    const sin = Math.sin(theta),
      cos = Math.cos(theta);
    const m = this.matrix;
    m.a = x * cos;
    m.b = x * sin;
    m.c = -sin;
    m.d = cos;
    m.tx = m.c * 125;
    m.ty = (cos - 1) * 125;
  }

  // A second barrel can cross the entire face in one phone frame.
  // Start that pass earlier while keeping the final release pose fixed.
  private handoffTime(span: number, beat: number) {
    if (this.doubleBarrel && span < beat) return Math.min(0.11, span * 0.7);
    return Math.min(0.15, span * 0.2);
  }

  private lift(e: Enemy, wind: number) {
    if (!e.ammo) return 0;
    return e.count === 0
      ? slide((this.entrance - BARREL_LIFT) / 0.17)
      : slide(wind * 3);
  }

  private loading(e: Enemy, time: number, beat: number) {
    // A late draw may first see the recoil several ticks into the second beat.
    const second = !!this.coffin && e.ammo === 1 && e.count > 0;
    const fired = second ? e.next - beat : this.fired;
    const age = time - fired;
    const eta = e.next - time;
    // Reserve the first part of a double throw for the first ball's
    // follow-through. Bring that arm home before winding it up again.
    const settle = Math.min(RECOVERY, beat * 0.45);
    const span =
      e.count === 0
        ? 0.74
        : Math.max(0.01, Math.min(beat, e.next - fired - settle));
    const wind = unit(1 - eta / span);
    this.loaded = this.lift(e, wind);
    const recovery = age >= 0 && age < settle;
    this.pitch.alpha = recovery ? 1 : this.loaded;
    this.pitch.time = recovery
      ? RELEASE + ((1 - RELEASE) * age) / settle
      : RELEASE * wind;
    if (this.coffin) this.reload(e, eta / beat, second);
    if (!this.loaded && e.count !== 0) return 0;
    return slide((eta - 0.02) / this.handoffTime(span, beat));
  }

  // The brother on the handle elbows the first egg down the pan. An opening
  // blast which cracks the last plate cancels both the shove and the extra egg.
  private reload(e: Enemy, left: number, second: boolean) {
    const pan = this.coffin;
    if (!pan) return;
    const both = e.ammo === 2 && (e.intercepted?.damage ?? 0) < e.hp;
    pan.rise = both ? slide((this.loaded - 0.15) / 0.85) : 0;
    pan.shove = slide((0.79 - left) / 0.31) - slide((0.43 - left) / 0.28);
    pan.helmet = this.loaded;
    if (second) this.loaded = 1;
  }

  private carry(e: Enemy, left: number) {
    const paired = e.ammo === 2 && this.rig.sockets.has('feed2');
    this.socket(paired ? 'feed2' : 'feed', this.grip);
    if (!this.coffin) return;
    // Ride the handle through the wrist snap, then slide to the mouth.
    const hold = slide((left - 0.23) / 0.52);
    const dx = paired
      ? (24 + 14 * slide((0.56 - left) / 0.25)) * this.coffin.rise
      : -85 * hold;
    const dy = paired ? 0 : 6 * hold;
    this.grip.x += dx * (this.pin[0] ?? 0) + dy * (this.pin[2] ?? 0);
    this.grip.y += dx * (this.pin[1] ?? 0) + dy * (this.pin[3] ?? 0);
  }

  private charging(e: Enemy, time: number) {
    this.rush.alpha = 0;
    if (e.path.type === 'lunge') {
      const before = e.at - time - e.path.span;
      this.rush.alpha = 1;
      this.rush.time =
        before > 0
          ? DASH * unit(1 - before / WINDUP)
          : DASH + (1 - DASH) * unit(-before / e.path.span);
    } else if (e.shove && e.shove.from < PERCH) {
      // Follow the same elbow through the first frames of the shove.
      this.rush.alpha = 1 - slide((time - e.shove.at) / RECOVERY);
      this.rush.time =
        DASH + (1 - DASH) * unit((PERCH - e.shove.from) / (PERCH - STRIKE));
    }
  }

  private socket(
    name: 'flank' | 'feed' | 'feed2' | 'bullseye',
    out: { x: number; y: number },
  ) {
    solveSocket(this.rig, this.pose, name, this.pin);
    out.x = this.pin[4] ?? 0;
    out.y = this.pin[5] ?? 0;
  }

  /** Resolve only in flight. No additional joint work for the rest of the fight. */
  aim(out: { x: number; y: number }) {
    if (!this.turn) return this.socket('bullseye', out);
    out.x = this.airborneAim.x;
    out.y = this.airborneAim.y;
  }

  private solve(time: number) {
    this.recoil.time = unit((time - this.struck) / 0.39);
    if (this.recoil.time >= 1) this.recoil.alpha = 0;
    if (this.perch) {
      this.perch.time = this.idle.time;
      this.perch.alpha =
        slide((this.entrance - 0.86) / 0.14) *
        (1 - this.pitch.alpha) *
        (1 - this.rush.alpha * slide(this.rush.time / DASH)) *
        (1 - this.recoil.alpha * (1 - slide(this.recoil.time)));
    }
    sample(this.rig, this.tracks, 0, this.pose);
    this.claim?.tuck(this.pose, this.entrance, time);
    solveWorld(this.rig, this.pose, this.matrix);
    if (!this.turn) return this.socket('flank', this.contact);
    bankHeadliner(
      this.rig,
      this.skin,
      this.pose,
      this.front,
      this.turn,
      this.airborneAim,
      this.contact,
    );
  }

  // Damage from a blast has no hit event. A direct blow already owns its recoil
  // even if contact held the rig offstage for several frames.
  private react(hp: number, time: number) {
    if (hp < this.health && !this.signalled) this.hit(time, 'blast');
    this.health = hp;
    this.signalled = false;
  }

  private flinch(s: FuryState, e: Enemy, time: number) {
    const hit = e.intercepted;
    const sweep = s.meter.sweep;
    if (hit?.cause !== 'super' || hit.damage >= e.hp || sweep.side !== 0)
      return;
    // A splash caught offstage kicks the shoulder on the way into the frame.
    const at = Math.max(sweep.until - SWEEP_TIME, e.born + s.grid.beat * 1.4);
    if (time >= at && this.struck < at) this.hit(at, 'hoof');
  }

  // The victim rides the jaw's local clock. Keep flight, recoil and the fuse on the arc.
  private demonstration(s: FuryState, e: Enemy) {
    const p = this.entrance;
    if (!this.guest || p >= BARREL_LIFT) return p;
    const turn = openingTurn(s);
    return turn?.[0] === e.actor ? turnPortion(p, turn[2], turn[1]) : p;
  }

  /** The contested weapon follows the same interpolated path as its wearer. */
  get distance() {
    return this.placement.d;
  }

  /** Return the sampled debut for the mouthful attached to this pose. @hot */
  update(s: FuryState, e: Enemy, time: number) {
    if (this.debut) {
      const path = e.path;
      this.entrance =
        e.count === 0 && path.type === 'arc'
          ? unit((time - path.at) / path.span)
          : 1;
      this.debut.time = this.demonstration(s, e);
      this.debut.alpha = this.entrance < 1 ? 1 : 0;
    }
    this.orient(e, time);
    this.idle.time = (time - e.born) / this.period;
    this.wear.time = this.idle.time * 1.67;
    this.wear.alpha = unit((e.maxHp - e.hp) / Math.max(1, e.maxHp - 1));
    const carry = this.loading(e, time, s.grid.beat);
    this.charging(e, time);
    this.flinch(s, e, time);
    this.react(e.hp, s.time);
    this.solve(time);
    if (e.bout?.move === 'chin') this.aim(this.contact);
    if (carry > 0) this.carry(e, (e.next - time) / s.grid.beat);
    // Let the hand carry it in. Release into the real world-space trajectory
    // before the final tick, including a boss whose shoulder is still recoiling.
    const tx = -this.placement.side * this.inset;
    this.muzzle.x = tx + (this.grip.x - tx) * carry;
    this.muzzle.y = -this.height + (this.grip.y + this.height) * carry;
    return this.debut?.time ?? this.entrance;
  }

  /** Keep the firing pose while the in-hand explosion throws its parts loose. */
  finish(time: number) {
    this.loaded = 0;
    this.solve(time);
  }
}
