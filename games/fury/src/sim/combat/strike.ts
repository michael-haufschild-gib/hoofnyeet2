import { pityCap } from '../content/realms';
import { pityFor } from '../fresh';
import { rebuff, wound } from './blast';
import { canRebound, followThrough, planted, type KickPreview } from './carry';
import { stageContact } from './venue';
import { partnerOf } from '../content/venues';
import { flipOver } from './paths';
import {
  breakCombo,
  bystander,
  jackpot,
  payCoins,
  slay,
  stokeMeter,
  stokeRage,
  unseat,
} from './slay';
import { BLAST, DRIVE_SPAN, STRIKE } from '../tuning';
import type { Cause, Enemy, FuryState, Grade, Missile } from '../types/types';
import type { SpecialAttack } from '../types/special';

/** Where a flipped dodger lands on the far side before marching back in. */
const LANDING = 215;
/** Two human taps roughly a quarter second apart still count as a pair. */
const KISS_TICKS = 29;

function kickPierce(s: FuryState, e: Enemy, extra: number, big: boolean) {
  if (e.actor === 'gutterBall') return 3;
  return s.mods.pierce + extra + (big ? followThrough(s.stop) : 0);
}

function turnsUpstage(s: FuryState, e: Enemy) {
  return s.stop >= 40 && s.phase === 'wave' && e.actor !== 'gutterBall';
}

/** Both the hoof and a paid release send a real body down the occupied lane. */
export function launchDrive(
  s: FuryState,
  e: Enemy,
  blow: Grade | SpecialAttack,
  big = false,
) {
  const load = e.kind === 'bearer' ? partnerOf(e.actor) : null;
  if (load) stageContact(s, 'carry', e.uid, e);
  const missile: Missile = {
    uid: e.uid,
    kind: 'drive',
    side: e.side,
    d: e.d - 1,
    end: e.d + DRIVE_SPAN,
    pierce: 2,
    chain: 1,
    big,
    bounced: false,
    actor: load ?? e.actor,
  };
  if (typeof blow === 'string') {
    missile.end = e.d + DRIVE_SPAN * s.mods.driveSpan;
    const extra = load && blow === 'perfect' ? 1 : 0;
    missile.pierce = kickPierce(s, e, extra, big);
    if (turnsUpstage(s, e)) missile.turn = 240;
  } else missile.specialAtHit = blow.atHit;
  s.missiles.push(missile);
  s.events.push({ type: 'launch', uid: e.uid, kind: 'drive', side: e.side });
}

function kickBomb(s: FuryState, e: Enemy, grade: Grade, cause: Cause) {
  slay(s, e, cause, grade);
  s.missiles.push({
    uid: e.uid,
    kind: 'bomb',
    side: e.side,
    d: e.d,
    end: e.d + 280,
    pierce: 1,
    chain: 1,
    big: grade === 'perfect',
    bounced: false,
    actor: e.actor,
  });
  s.events.push({ type: 'launch', uid: e.uid, kind: 'bomb', side: e.side });
}

function kickVip(s: FuryState, e: Enemy, grade: Grade, cause: Cause) {
  s.tally.monstered += 1;
  s.tally.score = Math.max(0, s.tally.score - 500);
  s.events.push({ type: 'vip', uid: e.uid, outcome: 'kicked', x: e.x });
  slay(s, e, cause, grade);
  breakCombo(s);
}

function kickDodger(s: FuryState, e: Enemy, grade: Grade, cause: Cause) {
  if (e.flips <= 0) {
    slay(s, e, cause, grade);
    return;
  }
  e.flips -= 1;
  const beat = s.grid.beat;
  e.v = (LANDING - STRIKE) / beat;
  flipOver(e, s.time, beat, LANDING);
  s.events.push({ type: 'flip', uid: e.uid, side: e.side });
}

function bankHeight(e: Enemy) {
  if (e.actor === 'biggles') return 196;
  if (e.actor === 'brunnhilde') return 276;
  return 250;
}

function match(s: FuryState, e: Enemy) {
  if (e.kissBy !== undefined) {
    if (s.step <= e.kissBy) jackpot(s, 'kiss', 0);
    return;
  }
  const mate = e.actor === 'braces' ? 'frenchie' : 'braces';
  const other = s.enemies.find((n) => n.actor === mate);
  if (other) other.kissBy = s.step + KISS_TICKS;
}

function kickPrize(s: FuryState, e: Enemy, grade: Grade, cause: Cause) {
  if (e.flips > 0) {
    e.flips -= 1;
    // Leave at least 200 ms on the ground before a dropped bank gets away.
    e.v = Math.min(e.v, 200);
    const coins = payCoins(s, 3, e.x, e.y + 60);
    const span = s.grid.beat * (1 + e.flips * 0.25);
    flipOver(e, s.time, span, STRIKE, bankHeight(e));
    s.events.push({ type: 'flip', uid: e.uid, side: e.side, coins });
    return;
  }
  slay(s, e, cause, grade);
  if (e.actor === 'gutterBall' && grade === 'perfect') launchDrive(s, e, grade);
  if (e.actor === 'braces' || e.actor === 'frenchie') match(s, e);
}

function kickSpring(s: FuryState, e: Enemy, grade: Grade, cause: Cause) {
  const prize = partnerOf(e.actor);
  if (!prize) throw new Error('Spring has no prize: ' + e.actor);
  stageContact(s, 'spring', e.uid, e);
  e.kind = 'pinata';
  e.actor = prize;
  e.hard = false;
  delete e.lift;
  e.flips = 1;
  kickPrize(s, e, grade, cause);
}

/** A perfect counter sends a shot back to its living thrower, hoof or Dung Fu. */
export function kickShot(s: FuryState, e: Enemy, grade: Grade, cause: Cause) {
  const thrower = s.enemies.find((other) => other.uid === e.owner);
  slay(s, e, cause, grade);
  if (grade !== 'perfect' || !thrower) return;
  if (thrower.kind !== 'boss') {
    slay(s, thrower, 'return', grade, 2);
    return;
  }
  const { uid, side, x, y } = thrower;
  s.events.push({
    type: 'hit',
    uid,
    side,
    grade,
    x,
    y,
    kind: 'boss',
    returned: e.uid,
  });
  // AUTO rests during Rampage. A hoofed return hits as hard as a direct Perfect.
  const damage = cause === 'rampage' ? 2 : 1;
  wound(s, thrower, damage, 'return', grade, 2);
}

/** Splashes waiting on every directly hit victim of a swing. */
export type KickBlasts = { d: number; radius: number }[];

function dismount(s: FuryState, e: Enemy, cause: Cause, big: boolean) {
  if (!e.riders) return false;
  if (big) unseat(s, e, cause, true);
  else if (e.hard && e.riders >= 3 && cause === 'kick' && !s.meter.special) {
    unseat(s, e, cause, false, 1);
    rebuff(s, e);
    return true;
  }
  return false;
}

function splashes(
  s: FuryState,
  e: Enemy,
  blasts: KickBlasts,
  before: number,
  died: boolean,
) {
  const every = s.mods.blastEvery;
  if (
    every > 0 &&
    Math.floor(s.tally.kills / every) > Math.floor(before / every)
  )
    blasts.push({ d: e.d, radius: BLAST });
  else if (died && s.muts.includes('volatile'))
    blasts.push({ d: e.d, radius: 105 });
}

function kickBody(
  s: FuryState,
  e: Enemy,
  grade: Grade,
  cause: Cause,
  blasts: KickBlasts,
) {
  const before = s.tally.kills;
  const big = grade === 'perfect' && planted(s, e);
  const stagger = dismount(s, e, cause, big);
  const heavy = grade === 'perfect' && e.maxHp > 1 ? 1 : 0;
  const died = !stagger && wound(s, e, s.mods.damage + heavy, cause, grade);
  if (e.kind === 'boss' || s.tally.kills === before) return;
  if (died && (grade === 'perfect' || e.kind === 'bearer'))
    launchDrive(s, e, grade, big);
  splashes(s, e, blasts, before, died);
}

type Handler = (
  s: FuryState,
  e: Enemy,
  grade: Grade,
  cause: Cause,
  blasts: KickBlasts,
) => void;

const HANDLERS: Record<Enemy['kind'], Handler> = {
  grunt: kickBody,
  bearer: kickBody,
  tandem: kickBody,
  bellows: kickBody,
  spring: kickSpring,
  runner: kickBody,
  tank: kickBody,
  flyer: kickBody,
  thrower: kickBody,
  boss: kickBody,
  dodger: kickDodger,
  pinata: kickPrize,
  bomber: kickBomb,
  shot: kickShot,
  vip: kickVip,
};

/** Would a tap on the selected target scatter a stack or send a powered drive? */
export function driveReady(s: FuryState, e: Enemy, press?: KickPreview) {
  if (
    s.meter.armed ||
    (press?.at ?? s.time) < s.pony.locks[e.side] ||
    !planted(s, e, press)
  )
    return false;
  if (canRebound(e)) return true;
  if (e.kind === 'boss' || HANDLERS[e.kind] !== kickBody) return false;
  return !!e.riders || e.hp <= s.mods.damage + (e.maxHp > 1 ? 1 : 0);
}

/** The crowd counts the combo at five. Until then a retry buys faster AUTO on real kicks. */
function comeback(s: FuryState, e: Enemy) {
  if (bystander(e) || s.tally.combo >= 5) return 1;
  const pity = pityFor(s.checkpoint.tries, pityCap(s.route, s.stop));
  return 1 + pity * 0.15;
}

/** Give one target its own reaction to the kick at the original point of contact. */
export function strike(
  s: FuryState,
  e: Enemy,
  grade: Grade,
  cause: Cause,
  blasts: KickBlasts,
) {
  s.events.push({
    type: 'hit',
    uid: e.uid,
    side: e.side,
    grade,
    x: e.x,
    y: e.y,
    kind: e.kind,
  });
  const gain = grade === 'perfect' ? 0.055 : 0.025;
  stokeMeter(s, gain * comeback(s, e));
  if (grade === 'perfect' && cause === 'kick') stokeRage(s, 0.0035);
  HANDLERS[e.kind](s, e, grade, cause, blasts);
}
