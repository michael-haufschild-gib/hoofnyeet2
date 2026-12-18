import { pityCap } from '../content/realms';
import { pityFor } from '../fresh';
import { wound } from './blast';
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
} from './slay';
import { BLAST, DRIVE_SPAN, STRIKE } from '../tuning';
import type { Cause, Enemy, FuryState, Grade } from '../types/types';

/** Where a flipped dodger lands on the far side before marching back in. */
const LANDING = 215;
/** Two human taps roughly a quarter second apart still count as a pair. */
const KISS_TICKS = 29;

function launchDrive(s: FuryState, e: Enemy, grade: Grade) {
  const load = e.kind === 'bearer' ? partnerOf(e.actor) : null;
  const extra = load && grade === 'perfect' ? 1 : 0;
  if (load) stageContact(s, 'carry', e.uid, e);
  s.missiles.push({
    uid: e.uid,
    kind: 'drive',
    side: e.side,
    d: e.d - 1,
    end: e.d + DRIVE_SPAN * s.mods.driveSpan,
    pierce: e.actor === 'gutterBall' ? 3 : s.mods.pierce + extra,
    chain: 1,
    big: false,
    bounced: false,
    actor: load ?? e.actor,
  });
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
  wound(s, thrower, 1, 'return', grade, 2);
}

/** Splashes waiting on every directly hit victim of a swing. */
export type KickBlasts = { d: number; radius: number }[];

function kickBody(
  s: FuryState,
  e: Enemy,
  grade: Grade,
  cause: Cause,
  blasts: KickBlasts,
) {
  const heavy = grade === 'perfect' && e.maxHp > 1 ? 1 : 0;
  const died = wound(s, e, s.mods.damage + heavy, cause, grade);
  if (!died || e.kind === 'boss') return;
  if (grade === 'perfect' || e.kind === 'bearer') launchDrive(s, e, grade);
  const every = s.mods.blastEvery;
  if (every > 0 && s.tally.kills % every === 0)
    blasts.push({ d: e.d, radius: BLAST });
  else if (s.muts.includes('volatile')) blasts.push({ d: e.d, radius: 105 });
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
