import { explode, wound } from './blast';
import { flipOver, knockBack } from './paths';
import {
  breakCombo,
  furious,
  growCombo,
  payCoins,
  perkFired,
  slay,
  stokeFury,
  stokeRage,
} from './slay';
import { noteKick } from './gear/tricks';
import { unleash } from './supers';
import {
  BLAST,
  BUFFER,
  DRIVE_SPAN,
  EARLY_GRACE,
  KICK_LOCK,
  REACH,
  STEP,
  STRIKE,
  SWEET,
  WHIFF_LOCK,
} from './tuning';
import type { Cause, Enemy, FuryState, Grade, Side } from './types';

/** Where a flipped dodger lands on the far side before marching back in. */
const LANDING = 215;
/** Seconds between beans. */
const BEANS_COOLDOWN = 8;

function arcProgress(s: FuryState, e: Enemy) {
  if (e.path.type !== 'arc') return 0;
  return (s.time - e.path.at) / e.path.span;
}

/** True when a tap on `side` could connect with this attacker right now. */
export function kickable(s: FuryState, e: Enemy, side: Side) {
  if (e.side !== side || e.crossed || e.path.type === 'hold') return false;
  if (e.path.type === 'arc')
    return e.kind === 'pinata' && arcProgress(s, e) >= 0.8;
  const stretch = furious(s) ? 1.5 : 1;
  return e.d <= REACH * s.mods.reach * stretch + e.v * EARLY_GRACE;
}

function gradeOf(s: FuryState, e: Enemy): Grade {
  if (e.path.type === 'arc')
    return arcProgress(s, e) >= 0.9 ? 'perfect' : 'good';
  const edge = STRIKE + (SWEET - STRIKE) * s.mods.sweet;
  return e.d <= edge ? 'perfect' : 'good';
}

/** How soon a kick should pick this attacker: a harmless piñata comes last. */
function urgency(e: Enemy) {
  return e.kind === 'pinata' ? e.d + 1000 : e.d;
}

function nearest(s: FuryState, side: Side) {
  let best: Enemy | undefined;
  for (const e of s.enemies) {
    if (!kickable(s, e, side)) continue;
    if (!best || urgency(e) < urgency(best)) best = e;
  }
  return best;
}

function launchDrive(s: FuryState, e: Enemy) {
  s.missiles.push({
    uid: e.uid,
    kind: 'drive',
    side: e.side,
    d: e.d - 1,
    end: e.d + DRIVE_SPAN * s.mods.driveSpan,
    pierce: s.mods.pierce,
    chain: 1,
    big: false,
    bounced: false,
    actor: e.actor,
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

/** A flipper with flips left sails over the pony; without, it just dies. */
function kickFlipper(s: FuryState, e: Enemy, grade: Grade, cause: Cause) {
  if (e.flips <= 0) {
    slay(s, e, cause, grade);
    return;
  }
  e.flips -= 1;
  const beat = s.grid.beat;
  if (e.kind === 'pinata') {
    payCoins(s, 3, e.x, e.y + 60);
    flipOver(e, s.time, beat * (1 + e.flips * 0.25), STRIKE);
  } else {
    e.v = (LANDING - STRIKE) / beat;
    flipOver(e, s.time, beat, LANDING);
  }
  s.events.push({ type: 'flip', uid: e.uid, side: e.side });
}

/** A PERFECT kick sends a shot back: it kills a thrower and dents a boss. */
function kickShot(s: FuryState, e: Enemy, grade: Grade, cause: Cause) {
  const thrower = s.enemies.find((other) => other.uid === e.owner);
  slay(s, e, cause, grade);
  if (grade !== 'perfect' || !thrower) return;
  if (thrower.kind !== 'boss') {
    slay(s, thrower, 'return', grade, 2);
    return;
  }
  const { uid, side, x, y } = thrower;
  s.events.push({ type: 'hit', uid, side, grade, x, y, kind: 'boss' });
  wound(s, thrower, 1, 'return', grade, 2);
}

function kickBody(s: FuryState, e: Enemy, grade: Grade, cause: Cause) {
  const heavy = grade === 'perfect' && e.maxHp > 1 ? 1 : 0;
  const died = wound(s, e, s.mods.damage + heavy, cause, grade);
  if (!died || e.kind === 'boss') return;
  if (grade === 'perfect') launchDrive(s, e);
  const every = s.mods.blastEvery;
  if (every > 0 && s.tally.kills % every === 0) explode(s, e.side, e.d, BLAST);
  else if (s.muts.includes('volatile')) explode(s, e.side, e.d, 105);
}

type Handler = (s: FuryState, e: Enemy, grade: Grade, cause: Cause) => void;

const HANDLERS: Record<Enemy['kind'], Handler> = {
  grunt: kickBody,
  runner: kickBody,
  tank: kickBody,
  flyer: kickBody,
  thrower: kickBody,
  boss: kickBody,
  dodger: kickFlipper,
  pinata: kickFlipper,
  bomber: kickBomb,
  shot: kickShot,
  vip: kickVip,
};

function strike(s: FuryState, e: Enemy, grade: Grade, cause: Cause) {
  s.events.push({
    type: 'hit',
    uid: e.uid,
    side: e.side,
    grade,
    x: e.x,
    y: e.y,
    kind: e.kind,
  });
  stokeFury(s, grade === 'perfect' ? 0.055 : 0.025);
  if (grade === 'perfect' && cause === 'kick') stokeRage(s, 0.0035);
  HANDLERS[e.kind](s, e, grade, cause);
}

/** Emergency beans: the miss becomes a shove for everyone nearby. */
function fart(s: FuryState) {
  s.pony.beansAt = s.time + BEANS_COOLDOWN;
  s.events.push({ type: 'beans' });
  for (const e of s.enemies) {
    if (e.path.type !== 'march' && e.path.type !== 'dash') continue;
    if (e.d > 320) continue;
    e.shove = { from: e.d, at: s.time };
    e.at += s.grid.beat * 2;
  }
}

/** Longest run of whiffs that still makes the next lockout worse. */
const FLAIL = 3;
/** Share of a lockout each further whiff in a run adds to the next. */
const FLAIL_COST = 0.8;
/** Route stops over which that cost is phased in: the first worlds forgive. */
const FLAIL_RAMP = 5;
/** Seconds after which an old whiff no longer counts towards a run of them. */
const COMPOSURE = 1.5;

/**
 * Counts this whiff towards a run of them. Flailing at nothing locks the legs
 * for longer each time, so hammering both buttons is slower than aiming.
 */
function flail(s: FuryState) {
  const last = s.pony.lastKick;
  const again = last.grade === 'whiff' && s.time - last.at < COMPOSURE;
  return again ? Math.min(FLAIL, s.pony.whiffs + 1) : 1;
}

function whiff(s: FuryState, side: Side) {
  const pony = s.pony;
  const streak = flail(s);
  const excused = !furious(s) && s.time <= pony.excused[side];
  const grade = excused ? 'good' : 'whiff';
  pony.aim = side;
  pony.lastKick = { at: s.time, side, grade, y: 0 };
  s.events.push({ type: 'kick', side, grade, d: 0, y: 0 });
  if (excused) pony.lock = s.time + KICK_LOCK;
  if (excused || furious(s)) return;
  if (s.mods.beans && s.time >= pony.beansAt) {
    fart(s);
    return;
  }
  s.tally.whiffs += 1;
  pony.whiffs = streak;
  const strict = Math.min(1, Math.max(0, s.stop - 1) / (FLAIL_RAMP - 1));
  const drag = 1 + FLAIL_COST * strict * (streak - 1);
  pony.lock = s.time + WHIFF_LOCK * s.mods.whiff * drag;
  if (s.mods.whiffPay > 0 && s.enemies.length > 0) {
    payCoins(s, s.mods.whiffPay, side * 60, 120);
    perkFired(s, 'salvage');
  }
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
function bide(s: FuryState, side: Side) {
  const patience = s.mods.patience;
  if (patience <= 0 || furious(s)) return false;
  if (s.time - s.pony.lastKick.at < SETTLE) return false;
  const reach = REACH * s.mods.reach;
  const waits = s.enemies
    .filter((e) => walksIn(e, side))
    .map((e) => (e.d - reach) / Math.max(1, e.v) - EARLY_GRACE);
  const soonest = Math.min(...waits);
  if (soonest > patience) return false;
  const pony = s.pony;
  pony.lock = s.time + Math.max(STEP, soonest);
  pony.queued = { side, until: pony.lock + BUFFER, bided: true };
  return true;
}

/** Who one connected kick lands on: usually just the nearest. */
function victims(s: FuryState, side: Side, first: Enemy, grade: Grade) {
  if (furious(s)) return s.enemies.filter((e) => kickable(s, e, side));
  if (grade !== 'perfect' || !s.mods.cleave) return [first];
  const more = s.enemies.filter(
    (e) => e !== first && kickable(s, e, side) && e.hp > 0 && !gentle(e),
  );
  return [first, ...more];
}

/** Bystanders a scrambling kick leaves alone. */
function gentle(e: Enemy) {
  return e.kind === 'vip' || e.kind === 'pinata';
}

/** Perks that answer a connected kick: bees and falling pianos. */
function answerPerks(s: FuryState, side: Side, grade: Grade) {
  const other: Side = side === 1 ? -1 : 1;
  if (s.mods.bees && grade === 'perfect') {
    const stung = s.enemies
      .filter((e) => e.side === other && e.hp === 1 && e.kind === 'grunt')
      .filter((e) => !e.hard)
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

/**
 * Nobody is asked to tap faster than a thumb can: whoever was due on the
 * heels of a kicked attacker flinches back far enough to be kicked in turn.
 */
function makeRoom(s: FuryState, side: Side) {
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

/** Lands a kick on `first` and on whoever else it takes with it. */
function connect(s: FuryState, side: Side, first: Enemy) {
  const rage = furious(s);
  const grade: Grade = rage ? 'perfect' : gradeOf(s, first);
  const pony = s.pony;
  pony.aim = side;
  pony.whiffs = 0;
  pony.lock = s.time + KICK_LOCK;
  pony.lastKick = { at: s.time, side, grade, y: first.y };
  s.events.push({ type: 'kick', side, grade, d: first.d, y: first.y });
  growCombo(s);
  if (grade === 'perfect') s.tally.perfects += 1;
  for (const e of victims(s, side, first, grade))
    strike(s, e, grade, rage ? 'fury' : 'kick');
  answerPerks(s, side, grade);
  if (rage) return;
  makeRoom(s, side);
  noteKick(s, side, grade);
}

/**
 * A tap that arrives while the legs are busy waits briefly for them. Spare
 * eyes holding a kick back ties up that leg only: a second tap on its side
 * changes nothing, and a tap on the other side is judged at once.
 */
function tapWhileLocked(s: FuryState, side: Side) {
  const pony = s.pony;
  const hold = pony.queued?.bided ? pony.queued : null;
  if (!hold) {
    pony.queued = { side, until: s.time + BUFFER, bided: false };
    return;
  }
  if (hold.side === side) return;
  const release = pony.lock;
  pony.lock = s.time;
  resolveTap(s, side, true);
  pony.lock = Math.max(pony.lock, release);
  pony.queued = hold;
}

/**
 * Judges one tap. A tap during a lockout waits briefly for it to end; a tap
 * with nothing in reach is a whiff, which costs the streak and a moment. A
 * tap that has already been `held` for its victim is not held again.
 */
export function resolveTap(s: FuryState, side: Side, held = false) {
  const pony = s.pony;
  if (s.time < pony.lock) {
    tapWhileLocked(s, side);
    return;
  }
  pony.queued = null;
  if (s.fury.armed) {
    unleash(s, side);
    return;
  }
  const first = nearest(s, side);
  if (first) connect(s, side, first);
  else if (held || !bide(s, side)) whiff(s, side);
}
