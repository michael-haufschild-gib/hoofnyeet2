import type { DeepReadonly } from '../../../../../packages/core/src/index';
import { bossFightOver, explode } from './blast';
import { creditSpecial, oppositionLeft, redeemSpecial } from './charge';
import { scuff, sendWake, tinGuard, TIN_GUARD_FROM } from './carry';
import { knockBack, shoveQueueMember } from './paths';
import {
  breakCombo,
  bystander,
  rampage,
  growCombo,
  payCoins,
  perkFired,
  slay,
} from './slay';
import { isResident, releaseAct } from './venue';
import { overtime } from '../content/realms';
import { noteKick } from '../gear/tricks';
import { sendOrder } from '../gear/crew';
import { strike, type KickBlasts } from './strike';
import { autoInSight, unleash } from './supers';
import { echoKick } from './wheel';
import {
  BUFFER,
  KICK_LOCK,
  REACH,
  STEP,
  STRIKE,
  SWEET,
  WHIFF_LOCK,
} from '../tuning';
import type {
  Enemy,
  FuryState,
  Grade,
  Phase,
  Side,
  WaitingKick,
} from '../types/types';

/** A press can turn the pony only while the controls can throw a kick. */
export function acceptsTap(phase: Phase) {
  return phase !== 'dead' && phase !== 'pick' && phase !== 'travel';
}

/** The sky kick can reach this far above a grounded target of the same size. */
const KICK_HEIGHT = 100;
/** Seconds between beans. */
const BEANS_COOLDOWN = 8;

function arcProgress(s: FuryState, e: Enemy) {
  if (e.path.type !== 'arc') return 0;
  return (s.time - e.path.at) / e.path.span;
}

/** A lunging boss leads with its nose, slightly ahead of a regular fighter. */
const BOSS_REACH = 135;

function sparePin(s: DeepReadonly<FuryState>, e: DeepReadonly<Enemy>) {
  if (e.actor !== 'pulletPin') return false;
  // Give the ball first dibs, including on a sweeping Rampage kick.
  return (
    s.enemies.some((n) => n.actor === 'gutterBall') ||
    s.missiles.some((m) => m.actor === 'gutterBall')
  );
}

/** The next strike-line beat to show on the key and sound, if a tap there is possible. */
export function strikeBeat(s: DeepReadonly<FuryState>, e: DeepReadonly<Enemy>) {
  const path = e.path;
  if (path.type === 'hold' || sparePin(s, e)) return null;
  if (path.type !== 'arc') return e.at;
  return e.kind === 'pinata' ? path.at + path.span : null;
}

/** True when a tap on `side` could connect with this attacker right now. */
export function kickable(s: FuryState, e: Enemy, side: Side) {
  if (e.side !== side || e.crossed || e.path.type === 'hold') return false;
  if (e.kind === 'boss')
    return (
      e.path.type === 'lunge' &&
      e.at - s.time <= e.path.span &&
      e.d <= BOSS_REACH * s.mods.reach
    );
  const stretch = s.mods.reach * (rampage(s) ? 1.5 : 1);
  if (e.d > REACH * stretch || e.y > KICK_HEIGHT * stretch) return false;
  if (sparePin(s, e)) return false;
  if (e.path.type === 'arc')
    return e.kind === 'pinata' && arcProgress(s, e) >= 0.8;
  return roundInReach(e, s.time);
}

/** Every pitch clears the barrel. A sling or glide can still climb above a high kick after halfway. */
function roundInReach(e: Enemy, time: number) {
  const path = e.path;
  if (path.type !== 'lob') return true;
  const late = path.flight === 'sling' || path.flight === 'glide';
  return e.at - time <= path.span * (late ? 0.25 : 0.5);
}

function judgeKick(s: FuryState, e: Enemy, rage: boolean): Grade {
  const stance = s.meter.special;
  if (stance?.id === 'dung' && !bystander(e)) {
    redeemSpecial(s, stance.atHit);
    return 'perfect';
  }
  if (rage) return 'perfect';
  if (e.path.type === 'arc')
    return arcProgress(s, e) >= 0.9 ? 'perfect' : 'good';
  const edge = (SWEET - STRIKE) * s.mods.sweet;
  return Math.abs(e.d - STRIKE) <= edge ? 'perfect' : 'good';
}

/** How soon a kick should pick this attacker: a harmless piñata comes last. */
function urgency(s: FuryState, e: Enemy) {
  if (e.kind === 'pinata') return e.d + 1000;
  if (s.time >= s.pony.invuln) return e.d;
  const beat = Math.abs(e.d - STRIKE);
  if (tinGuard(s, e) !== 'braced') return beat;
  // During mercy a hat can safely wait behind a clean counter. Never redirect a hoof into a VIP.
  for (const passer of s.enemies) {
    if (passer.kind === 'vip' && kickable(s, passer, e.side)) return beat;
  }
  return beat + REACH;
}

/** The lane cue and the kick must agree on which body gets the first blow. @hot */
export function weighKick(
  s: FuryState,
  side: Side,
  e: Enemy,
  best: Enemy | undefined,
) {
  if (!kickable(s, e, side)) return best;
  return !best || urgency(s, e) < urgency(s, best) ? e : best;
}

function nearest(s: FuryState, side: Side) {
  let best: Enemy | undefined;
  for (const e of s.enemies) best = weighKick(s, side, e, best);
  return best;
}

/** Emergency beans: the miss becomes a shove for everyone nearby. */
function fart(s: FuryState) {
  s.pony.beansAt = s.time + BEANS_COOLDOWN;
  s.events.push({ type: 'beans' });
  for (const e of s.enemies) {
    if (e.d <= 320) shoveQueueMember(e, s.time, s.grid.beat * 2);
  }
}

/** Longest run of whiffs the crowd has a name for. */
const FLAIL = 3;
/** Seconds after which an old whiff no longer counts towards a run of them. */
const COMPOSURE = 1.5;

/**
 * Counts this whiff towards a run of them. A run costs the combo and the
 * crowd's respect, never responsiveness: every whiff locks one leg briefly.
 */
function flail(s: FuryState) {
  const last = s.pony.lastKick;
  const again = last.grade === 'whiff' && s.time - last.at < COMPOSURE;
  return again ? Math.min(FLAIL, s.pony.whiffs + 1) : 1;
}

function insure(s: FuryState, side: Side) {
  if (s.mods.whiffPay <= 0 || !s.enemies.length) return;
  // One accident can cover both legs. Missing on purpose mustn't outpay a clean pile.
  if (s.step < (s.pony.claimTick ?? 0)) return;
  s.pony.claimTick = s.step + Math.round(2 / STEP);
  payCoins(s, s.mods.whiffPay, side * 60, 120);
  perkFired(s, 'salvage');
}

function kickAir(s: FuryState, side: Side, grade: 'good' | 'whiff', y = 0) {
  s.pony.lastKick = { at: s.time, side, grade, y };
  s.events.push({ type: 'kick', side, grade, d: 0, y });
}

function whiff(s: FuryState, side: Side, free: boolean) {
  // Paid blasts can already have sealed the fight while a volley is still live.
  if (s.phase === 'boss' && !oppositionLeft(s)) return kickAir(s, side, 'good');
  const pony = s.pony;
  const streak = flail(s);
  const excused = !rampage(s) && s.time <= pony.excused[side];
  kickAir(s, side, excused ? 'good' : 'whiff');
  if (!excused) scuff(s, side);
  if (free) return;
  if (excused) {
    // Cover a swing already on its way when a helper took the target.
    if (s.stop >= TIN_GUARD_FROM && s.time >= pony.invuln)
      pony.excused[side] = 0;
    pony.locks[side] = s.time + KICK_LOCK;
    return;
  }
  chargeMiss(s, side, streak);
}

function chargeMiss(s: FuryState, side: Side, streak: number) {
  const pony = s.pony;
  if (rampage(s)) return;
  if (s.mods.beans && s.time >= pony.beansAt) {
    fart(s);
    return;
  }
  s.tally.whiffs += 1;
  pony.whiffs = streak;
  pony.locks[side] = s.time + WHIFF_LOCK * s.mods.whiff;
  insure(s, side);
  if (!s.mods.wobble) breakCombo(s);
}

function walksIn(e: Enemy, side: Side) {
  if (e.side !== side || e.crossed || e.kind === 'vip') return false;
  return e.path.type === 'march' || e.path.type === 'dash';
}

function divesIn(e: Enemy, side: Side) {
  return e.side === side && !e.crossed && e.path.type === 'swoop';
}

/** Seconds after a kick before spare eyes will hold another tap. */
const SETTLE = 0.3;

/**
 * Spare eyes: a tap thrown a moment early is held until its victim has walked
 * into reach. True when the tap was held instead of judged.
 */
function bide(s: FuryState, side: Side, previousKickAt: number) {
  const patience = s.mods.patience;
  if (patience <= 0 || rampage(s)) return false;
  if (s.time - previousKickAt < SETTLE) return false;
  const reach = REACH * s.mods.reach;
  let soonest = patience + STEP;
  for (const e of s.enemies) {
    if (!walksIn(e, side)) continue;
    soonest = Math.min(soonest, (e.d - reach) / Math.max(1, e.v));
  }
  if (soonest > patience) return false;
  const pony = s.pony;
  pony.locks[side] = s.time + Math.max(STEP, soonest);
  pony.queued[side] = { until: pony.locks[side] + BUFFER, bided: true };
  return true;
}

/** Who one connected kick lands on: usually just the nearest. */
function victims(s: FuryState, side: Side, first: Enemy, grade: Grade) {
  if (rampage(s)) return s.enemies.filter((e) => kickable(s, e, side));
  if (grade !== 'perfect' || !s.mods.cleave) return [first];
  const more = s.enemies.filter(
    (e) => e !== first && kickable(s, e, side) && e.hp > 0 && !bystander(e),
  );
  return [first, ...more];
}

function stingable(e: Enemy) {
  return e.hp === 1 && !e.hard && (e.kind === 'grunt' || isResident(e));
}

/** Perks that answer a connected kick: bees and falling pianos. */
function answerPerks(s: FuryState, side: Side, grade: Grade) {
  const other: Side = side === 1 ? -1 : 1;
  if (s.mods.bees && grade === 'perfect') {
    const stung = s.enemies
      .filter((e) => e.side === other && stingable(e))
      .sort((a, b) => a.d - b.d)[0];
    if (stung) {
      s.events.push({ type: 'bees', uid: stung.uid, side: other });
      slay(s, stung, 'perk', 'good');
    }
  }
  const every = s.mods.pianoEvery;
  if (every > 0 && s.tally.combo > 0 && s.tally.combo % every === 0) {
    const left = s.enemies.filter((e) => e.side === -1).length;
    const crowd: Side = left * 2 >= s.enemies.length ? -1 : 1;
    s.events.push({ type: 'piano', side: crowd });
    explode(s, crowd, 330, 260);
  }
}

/**
 * Least time a landed kick buys before anyone else on that side is due. With
 * the tenth of a second a late tap is allowed, it is as long as a reaction.
 */
const BREATHER = 0.2;
/** Seconds between attackers that a kick has pushed back together. */
const STAGGER = 0.05;

/** A body can steal the very last playable tick of a charge or a shot.
 * Check the late arrival at the strike line without rewinding its tell. */
function checkRush(s: FuryState, side: Side) {
  for (const e of s.enemies) {
    if (e.side !== side) continue;
    const path = e.path.type;
    if (path !== 'lunge' && path !== 'lob') continue;
    // Keep landed shots flat. Rewinding the arc would fake a second hop.
    const limit = path === 'lunge' ? s.pony.locks[side] : s.time;
    if (e.at < limit) knockBack(e, s.time, limit);
  }
}

/**
 * Nobody is asked to tap faster than a thumb can: whoever was due on the
 * heels of a kicked attacker flinches back far enough to be kicked in turn.
 */
function makeRoom(s: FuryState, side: Side) {
  checkRush(s, side);
  const queue = s.enemies
    .filter((e) => (walksIn(e, side) || divesIn(e, side)) && e.hp > 0)
    .sort((a, b) => a.at - b.at);
  let due = s.time + BREATHER;
  for (const e of queue) {
    if (e.at >= due) return;
    knockBack(e, s.time, due);
    due += STAGGER;
  }
}

// Show a kick at helmet height without claiming a hit or an extra whiff.
function glance(s: FuryState, e: Enemy) {
  if (s.checkpoint.tries < 2 && !overtime(s.route, s.stop)) scuff(s, e.side);
  kickAir(s, e.side, 'good', e.y);
  s.events.push({ type: 'clang', uid: e.uid, side: e.side });
}

/** Lands a kick on `first` and on whoever else it takes with it. */
function connect(s: FuryState, side: Side, first: Enemy) {
  const pony = s.pony;
  pony.locks[side] = s.time + KICK_LOCK;
  if (tinGuard(s, first) === 'braced') return glance(s, first);
  const rage = rampage(s);
  const grade = judgeKick(s, first, rage);
  pony.whiffs = 0;
  pony.lastKick = { at: s.time, side, grade, y: first.y };
  s.events.push({ type: 'kick', side, grade, d: first.d, y: first.y });
  growCombo(s, grade);
  creditSpecial(s);
  // A cleave lands everywhere at once. Its own splash cannot steal a body
  // the same swing is about to launch.
  const blasts: KickBlasts = [];
  if (grade === 'perfect') {
    sendOrder(s, first);
    sendWake(s, first);
  }
  const struck = victims(s, side, first, grade);
  for (const e of struck)
    if (s.enemies.includes(e))
      strike(s, e, grade, rage ? 'rampage' : 'kick', blasts);
  releaseAct(s, first, struck);
  for (const { d, radius } of blasts) explode(s, side, d, radius);
  answerPerks(s, side, grade);
  if (rage) return echoKick(s, side, first);
  makeRoom(s, side);
  noteKick(s, side, grade);
}

/** A fresh press can release the held kick early. Its original charge predates any newly armed AUTO. */
function interruptHold(s: FuryState, side: Side) {
  if (s.phase === 'clear' || bossFightOver(s)) return;
  const first = nearest(s, side);
  if (!first || bystander(first)) return;
  s.pony.queued[side] = null;
  connect(s, side, first);
}

/** Only a recovering leg needs a new buffer. Spare Eyes already owns its tap. */
function tapWhileLocked(s: FuryState, side: Side, free: boolean) {
  const queued = s.pony.queued;
  if (queued[side]?.bided) return interruptHold(s, side);
  const next: WaitingKick = { until: s.time + BUFFER, bided: false };
  if (s.meter.armed) next.weapon = s.meter.weapon;
  if (free) next.free = true;
  queued[side] = next;
}

/** Turn on the actual press, even when this leg needs another beat to fire. */
export function resolveTap(
  s: FuryState,
  side: Side,
  previousKickAt = s.pony.lastKick.at,
  covered = s.meter.special?.id === 'dung',
) {
  s.pony.aim = side;
  s.pony.aimedAt = s.time;
  swing(s, side, previousKickAt, covered);
}

function autoShot(s: FuryState, side: Side, waiting?: WaitingKick) {
  if (!s.meter.armed) return false;
  const fire = oppositionLeft(s) && autoInSight(s, side);
  if (fire && waiting && waiting.weapon !== s.meter.weapon) return false;
  if (fire) unleash(s, side);
  // The gun takes the queue. The hoof can still catch a falling pig.
  const prize = nearest(s, side);
  if (prize?.kind === 'pinata') connect(s, side, prize);
  else if (!fire) whiff(s, side, true);
  return true;
}

/** A busy leg waits briefly. Spare Eyes can hold a tap for its victim only once. */
function swing(
  s: FuryState,
  side: Side,
  previousKickAt: number,
  free: boolean,
  waiting?: WaitingKick,
) {
  const pony = s.pony;
  if (s.time < pony.locks[side]) {
    tapWhileLocked(s, side, free);
    return;
  }
  pony.queued[side] = null;
  // The other leg can arrive between the final kill and the escort purge.
  if (s.phase === 'clear' || bossFightOver(s)) return kickAir(s, side, 'good');
  if (autoShot(s, side, waiting)) return;
  const first = nearest(s, side);
  if (first) connect(s, side, first);
  else if (free || waiting?.bided || !bide(s, side, previousKickAt))
    whiff(s, side, free);
}

/** Both legs, in the order a waiting tap on each is released. */
const LEGS: readonly Side[] = [-1, 1];

/** A buffered hit keeps its priority but cannot count as a fresh press. */
export function releaseWaitingTaps(s: FuryState) {
  const pony = s.pony;
  for (const side of LEGS) {
    const queued = pony.queued[side];
    if (!queued || s.time < pony.locks[side]) continue;
    pony.queued[side] = null;
    if (s.time > queued.until) continue;
    const free = queued.free ?? s.meter.special?.id === 'dung';
    swing(s, side, pony.lastKick.at, free, queued);
  }
}
