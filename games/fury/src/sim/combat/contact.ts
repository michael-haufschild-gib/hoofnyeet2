import { missedBout } from './boss/replies';
import { closeFuryClock } from '../clock';
import { bossFightOver, explode, PERCH, purge, wound } from './blast';
import { redeemSpecial } from './charge';
import { awardFeats } from '../gear/feats';
import { gooseGuards } from '../gear/gadgets';
import { retreat, shoveQueueMember } from './paths';
import { kickShot } from './strike';
import { CHORD_TICKS } from '../footwork';
import { BRIM_FOLLOW, TIN_GUARD_FROM } from './carry';
import { overtime, pityCap } from '../content/realms';
import { pityFor } from '../fresh';
import {
  breakCombo,
  landedRecently,
  rampage,
  payCoins,
  perkFired,
  slay,
  stokeMeter,
  wheelPassenger,
} from './slay';
import {
  beforeDeadline,
  BLAST,
  CONTACT_EDGE,
  HEAVY_FROM,
  INVULN,
  NEVER,
  SPAWN,
  STEP,
  STRIKE,
} from '../tuning';
import type { Enemy, FuryState } from '../types/types';
import { FAN_STOP, fanMail } from '../types/footwork';

// From level 20 the queue backs off during mercy, not after it.
const SHARED_MERCY = 19;

function remove(s: FuryState, e: Enemy) {
  const index = s.enemies.indexOf(e);
  if (index >= 0) s.enemies.splice(index, 1);
}

/** Bounces an attacker off the pony; a boss goes back to its perch instead. */
function repel(s: FuryState, e: Enemy) {
  if (e.kind === 'boss') {
    missedBout(e, s.time);
    retreat(e, s.time, PERCH);
  } else remove(s, e);
}

/**
 * A landed kick shortens the wait for a lost heart.
 * Overtime disables both routes to recovery.
 */
function mendTime(s: FuryState) {
  if (overtime(s.route, s.stop)) return NEVER;
  const pace = 6 + Math.min(16, s.stop * 4);
  const late = Math.min(6, Math.max(0, s.stop - TIN_GUARD_FROM));
  return (pace + late * 6) * s.mods.mend;
}

/** Rubber ducky: a cleared wave shakes one hit off. */
export function ringHeal(s: FuryState) {
  const pony = s.pony;
  if (!s.mods.waveHeal || overtime(s.route, s.stop)) return;
  if (pony.hearts >= pony.maxHearts) return;
  pony.hearts += 1;
  s.events.push({ type: 'heal', hearts: pony.hearts });
  perkFired(s, 'lifering');
}

/** Hits wear off on their own; there is no meter, only a redder screen. */
function recover(s: FuryState) {
  const pony = s.pony;
  if (pony.hearts >= pony.maxHearts || s.time < pony.mendAt) return;
  pony.hearts += 1;
  pony.mendAt = s.time + mendTime(s);
  s.events.push({ type: 'heal', hearts: pony.hearts });
}

function die(s: FuryState, e: Enemy) {
  if (s.pony.defib) {
    s.pony.defib = false;
    s.pony.hearts = Math.min(2, s.pony.maxHearts);
    s.pony.invuln = s.time + 2.5;
    s.events.push({ type: 'revive' });
    purge(s, 'perk');
    return;
  }
  s.killer = e.actor;
  s.tally.deaths += 1;
  s.checkpoint.tally.deaths += 1;
  s.checkpoint.tries += 1;
  closeFuryClock(s);
  awardFeats(s, false);
  s.phase = 'dead';
  s.since = s.time;
  s.events.push({ type: 'dead', actor: e.actor });
  s.events.push({ type: 'phase', phase: 'dead' });
}

/** A hit staggers everyone close by a beat, so one mistake is not three. */
function recoil(s: FuryState) {
  const beat = s.grid.beat;
  for (const e of s.enemies) {
    if (e.kind === 'vip' || e.d > 260 || e.at - s.time > beat) continue;
    shoveQueueMember(e, s.time, beat);
  }
}

/**
 * The whole queue backs off three beats, as if flushed, and nothing can hurt
 * the pony until it has had those beats to find the rhythm again.
 */
function flushQueue(s: FuryState) {
  const pause = s.grid.beat * 3;
  for (const e of s.enemies) {
    if (e.kind !== 'vip') shoveQueueMember(e, s.time, pause);
  }
  if (s.stop < SHARED_MERCY) s.pony.invuln += pause;
  else s.pony.invuln = Math.max(s.pony.invuln, s.time + pause);
  perkFired(s, 'flush');
}

/** Perks that make a hit cost whoever landed it. */
function payBack(s: FuryState, e: Enemy) {
  if (s.mods.painFury > 0) {
    stokeMeter(s, s.mods.painFury);
    perkFired(s, 'valve');
  }
  if (s.mods.thorns) {
    const both = landedRecently(s);
    explode(s, e.side, 80, BLAST * (both ? 1.3 : 0.85));
    if (both) explode(s, e.side === 1 ? -1 : 1, 80, BLAST * 1.3);
    perkFired(s, 'spikes');
  }
  if (s.mods.flush) flushQueue(s);
}

// The load is visible before the first tap. A failed parry can delay
// the blow but must never cost more than taking the same charge head-on.
function crushes(s: FuryState, e: Enemy) {
  if (s.stop >= FAN_STOP)
    return e.hard || e.kind === 'boss' || e.kind === 'shot';
  if (s.stop < 84 || !e.hard) return false;
  return (e.riders ?? 0) >= (s.stop < 96 ? 6 : 5);
}

/** Health taken if the attack lands now. A packed scene can share one crowd read. */
export function contactDamage(s: FuryState, e: Enemy, mail = fanMail(s)) {
  const { hearts, maxHearts } = s.pony;
  if (s.stop < HEAVY_FROM || hearts < maxHearts || hearts <= 2 || mail > 0)
    return 1;
  if (!overtime(s.route, s.stop) || crushes(s, e)) return 2;
  return 1;
}

function hitCover(s: FuryState) {
  if (!s.mods.ghost) return INVULN;
  return s.stop < SHARED_MERCY ? INVULN * 2 : 1.6;
}

// A steady finish needs both hooves planted. A second landed half of
// the same paired kick does not spend the follow-through.
function follows(s: FuryState, opened: number) {
  const scuffed = s.pony.scuffedUntil;
  const recovered = Math.max(scuffed?.[-1] ?? 0, scuffed?.[1] ?? 0);
  return (
    !beforeDeadline(opened, recovered) &&
    !beforeDeadline(opened + CHORD_TICKS * STEP, s.pony.lastKick.at)
  );
}

// Resolve existing protection first. Leave the contest, grade and movement
// of every timely reply alone until this helmet would actually take a heart.
function brimTicks(s: FuryState, e: Enemy) {
  const until = e.brimUntil;
  if (until === undefined || !beforeDeadline(s.time, until)) return 0;
  if (e.rung !== s.pony.scuffedUntil?.[e.side]) return 0;
  if ((e.previousD ?? 0) <= CONTACT_EDGE) return 0;
  if (s.stop >= 48 && !follows(s, until - BRIM_FOLLOW)) return 0;
  return Math.ceil((until - s.time) / STEP - 1e-7);
}

function holdBrim(s: FuryState, e: Enemy) {
  const ticks = brimTicks(s, e);
  if (!ticks) return false;
  // Buckle at the heel and arrive back at this crossing, even on a fast dash.
  if (s.stop >= 48) e.at += ticks * STEP;
  else delete e.brimUntil;
  e.shove = { from: e.d, at: s.time, span: (ticks - 0.5) * STEP };
  return true;
}

function hurt(s: FuryState, e: Enemy) {
  if (holdBrim(s, e)) return;
  const pony = s.pony;
  const mail = fanMail(s);
  pony.hearts -= contactDamage(s, e, mail);
  s.tally.hurts += 1;
  pony.mendAt = s.time + mendTime(s);
  const pity = pityFor(s.checkpoint.tries, pityCap(s.route, s.stop));
  pony.invuln = s.time + hitCover(s) + pity * s.grid.beat * 0.75;
  pony.excused = { [-1]: pony.invuln, 1: pony.invuln };
  breakCombo(s);
  s.events.push({
    type: 'hurt',
    ...(mail && crushes(s, e) ? { fan: true } : {}),
    uid: e.uid,
    actor: e.actor,
    hearts: pony.hearts,
    side: e.side,
  });
  repel(s, e);
  if (pony.hearts <= 0) {
    die(s, e);
    return;
  }
  recoil(s);
  payBack(s, e);
  if (!s.mods.blackhole || pony.blackholeUsed) return;
  pony.blackholeUsed = true;
  purge(s, 'perk');
}

/** Bounces off a pony that cannot be hurt, or dies of its vengeful ghost. */
function rebound(s: FuryState, e: Enemy) {
  if (s.mods.ghost && e.kind !== 'boss' && !e.hard) {
    perkFired(s, 'ghostly');
    slay(s, e, 'perk', 'good');
    return;
  }
  bounce(s, e);
}

function bounce(s: FuryState, e: Enemy) {
  s.events.push({ type: 'bonk', uid: e.uid, side: e.side });
  repel(s, e);
}

// The guard meets an attack at the heel. Only a round with a living
// headliner to receive it can fly back across the stage.
function counterGuard(s: FuryState, e: Enemy) {
  if (s.stop < TIN_GUARD_FROM || s.phase !== 'boss') return false;
  if (e.kind === 'boss' && e.path.type === 'lunge') {
    wound(s, e, 1, 'special', 'good');
    return true;
  }
  if (e.kind !== 'shot' || e.path.type !== 'lob') return false;
  const owner = s.enemies.find((actor) => actor.uid === e.owner);
  if (owner?.kind !== 'boss' || owner.hp <= 0) return false;
  kickShot(s, e, 'perfect', 'special');
  return true;
}

function turnAside(s: FuryState, e: Enemy) {
  const cover = s.meter.special ?? s.meter.guard;
  if (!cover) return false;
  // The extra breath protects tired thumbs without another attack or receipt.
  if ('untilTick' in cover && s.step >= cover.untilTick) {
    bounce(s, e);
    return true;
  }
  const guarded = redeemSpecial(s, cover) ? 'saved' : 'covered';
  s.events.push({ type: 'bonk', uid: e.uid, side: e.side, guarded });
  if (!cover.footwork || !counterGuard(s, e)) repel(s, e);
  return true;
}

// A bomb has its own detonation. Parade guests can only bounce or be trampled.
function crowdBite(e: Enemy) {
  return wheelPassenger(e) && e.kind !== 'bomber' && !e.parade;
}

// A lighter bite cannot shield Buttercup from a simultaneous heavier one.
// Compare only after protection and keep arrival order on ties.
function settleImpact(s: FuryState, e: Enemy, live: readonly Enemy[]) {
  if (live.length < 2 || !crowdBite(e)) return hurt(s, e);
  const mail = fanMail(s);
  const damage = contactDamage(s, e, mail);
  for (const other of live) {
    if (
      !crowdBite(other) ||
      contactDamage(s, other, mail) <= damage ||
      (s.stop >= 48 && brimTicks(s, other) > 0) ||
      !s.enemies.includes(other)
    )
      continue;
    hurt(s, other);
    if (s.enemies.includes(e)) rebound(s, e);
    return;
  }
  hurt(s, e);
}

/** An attacker reached the pony: trampled, mercy, a helmet, or a hit. */
function bite(s: FuryState, e: Enemy, live: readonly Enemy[]) {
  const pony = s.pony;
  if (rampage(s) && e.kind !== 'boss') {
    if (!landedRecently(s)) return bounce(s, e);
    slay(s, e, 'rampage', 'perfect');
    return;
  }
  if (beforeDeadline(s.time, pony.invuln)) {
    rebound(s, e);
    return;
  }
  if (turnAside(s, e) || gooseGuards(s, e)) return;
  if (s.rampart?.stage === 'open') return bounce(s, e);
  if (pony.helmet) {
    pony.helmet = false;
    pony.invuln = s.time + 0.6;
    s.events.push({ type: 'block', uid: e.uid, side: e.side });
    repel(s, e);
    return;
  }
  settleImpact(s, e, live);
}

/** A VIP walks straight through, pays out as it passes, and leaves. */
function walkVip(s: FuryState, e: Enemy) {
  const along = STRIKE + e.v * (e.at - s.time);
  if (along > 0) return;
  if (!e.crossed) {
    e.crossed = true;
    s.tally.spared += 1;
    s.tally.score += 500;
    const pony = s.pony;
    if (pony.hearts < pony.maxHearts && !overtime(s.route, s.stop)) {
      pony.hearts = Math.min(pony.maxHearts, pony.hearts + s.mods.vipHeal);
      s.events.push({ type: 'heal', hearts: pony.hearts });
    } else payCoins(s, 5, 0, 120);
    s.events.push({ type: 'vip', uid: e.uid, outcome: 'spared', x: e.x });
  }
  if (e.d > SPAWN - 40) remove(s, e);
}

function waitForAnswer(s: FuryState, e: Enemy) {
  if (s.meter.detonationTick !== undefined && !rampage(s)) return true;
  const pending = s.meter.solo;
  if (pending?.kind !== 'gold' && pending?.kind !== 'command') return false;
  return !rampage(s) || e.kind === 'boss';
}

function touch(s: FuryState, e: Enemy, live: readonly Enemy[]) {
  if (e.kind === 'pinata') {
    s.events.push({ type: 'bonk', uid: e.uid, side: e.side });
    remove(s, e);
    return;
  }
  if (waitForAnswer(s, e)) {
    // A primed somersault or a legal S already down can answer this contact.
    // Keep the attacker on its real side until launch or chord cancellation.
    e.at += STEP;
    return;
  }
  // Mercy and knockback can put a bonus marcher behind the expiry beat.
  if (e.parade && !rampage(s)) return bounce(s, e);
  if (e.kind === 'bomber') {
    remove(s, e);
    explode(s, e.side, 0, BLAST);
    explode(s, e.side === 1 ? -1 : 1, 0, BLAST);
    // A contact bomb can end the bout before its own bite.
    if (bossFightOver(s)) return;
  }
  bite(s, e, live);
}

function contactDue(e: Enemy) {
  if (e.kind === 'vip') return true;
  // A successful shove starts at the old coordinate. Its victim is already receding.
  return (
    !e.shove &&
    !e.bout?.free &&
    e.path.type !== 'arc' &&
    e.path.type !== 'hold' &&
    e.d <= CONTACT_EDGE
  );
}

/** Resolves everyone who has reached the pony this step. */
export function stepContacts(s: FuryState) {
  // Freeze arrivals after the hoof strikes. Mercy recoil from one collision
  // cannot revoke its neighbour's simultaneous rebound.
  const live = s.enemies.filter(contactDue);
  for (const e of live) {
    if (s.phase === 'dead') return;
    if (bossFightOver(s)) break;
    // A previous contact can kill the rest of the pile in retaliation.
    if (!s.enemies.includes(e)) continue;
    if (e.kind === 'vip') walkVip(s, e);
    else touch(s, e, live);
  }
  recover(s);
}
