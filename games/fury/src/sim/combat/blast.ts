import { answerBout } from './boss/replies';
import { hitsPanel } from '../chart/rampart';
import { circuitLength } from '../content/worlds';
import { bossAct, hasAct, isSolarBoss } from '../content/bosses';
import { isBank } from '../content/roster';
import { BANK_FLIPS, LESSON_STOPS } from '../tuning';
import { visiblePrey } from '../gear/crew';
import { knockBack, nextBeat, retreat } from './paths';
import { bystander, excuse, slay } from './slay';
import type {
  Cause,
  Enemy,
  FuryState,
  Grade,
  Side,
  Strike,
} from '../types/types';

/** Where a boss waits between lunges. */
export const PERCH = 250;

/** Pushes a surviving heavy back: a boss to its perch, a tank a beat away. */
export function rebuff(s: FuryState, e: Enemy) {
  if (e.kind === 'boss') {
    if (e.bout) delete e.bout.free;
    retreat(e, s.time, PERCH);
    return;
  }
  const back = nextBeat(s.grid, s.time + s.grid.beat * 0.6);
  knockBack(e, s.time, Math.max(e.at, back));
}

/** What still works on an attacker in a tin hat: the pony's own doing. */
const HOOFWORK: readonly Cause[] = [
  'kick',
  'rampage',
  'trick',
  'special',
  'return',
];

/** True when this cannot touch that attacker: it has to be kicked. */
function shrugs(e: Enemy, cause: Cause) {
  if (cause === 'super' && e.kind !== 'boss') return false;
  return e.hard === true && !HOOFWORK.includes(cause);
}

/** Only a nuke can take a full duet's life on entry. It lands on the pitch, even after its sweep ends. */
function nuclearFinish(s: FuryState, e: Enemy, cause: Cause) {
  if (cause !== 'super' || e.kind !== 'boss' || isSolarBoss(e.actor))
    return false;
  const sweep = s.meter.sweep;
  return (
    makingEntrance(e) ||
    !!e.intercepted ||
    (sweep.side === 0 && s.time < sweep.until)
  );
}

/** After the second Sun, each headliner keeps a last plate for the player. */
function hardBoiled(s: FuryState, e: Enemy, cause: Cause) {
  if (e.kind !== 'boss' || HOOFWORK.includes(cause)) return false;
  const lap = circuitLength(s.route);
  if (isSolarBoss(e.actor)) return s.stop >= lap;
  return s.stop >= 2 * lap && !nuclearFinish(s, e, cause);
}

/** Opening ammunition is already loaded while its owner can still be offstage. */
export function makingEntrance(e: Enemy) {
  return e.kind === 'boss' && e.count === 0 && (e.ammo > 0 || !!e.bout);
}

/** Until they physically leave, even doomed bosses can have live shots to return. */
export function bossFightOver(s: FuryState) {
  return s.phase === 'boss' && !s.enemies.some((e) => e.kind === 'boss');
}

/** A lethal opening hit is settled on the pitch. Do not sell that target twice. */
export function survivingBosses(s: FuryState) {
  let alive = 0;
  for (const e of s.enemies) {
    if (e.kind !== 'boss' || e.hp <= 0) continue;
    const hit = e.intercepted;
    if (!hit || hit.damage < e.hp || hardBoiled(s, e, hit.cause)) alive++;
  }
  return alive;
}

/** As `shrugs`, and the tin hat rings when it does. */
export function deflects(s: FuryState, e: Enemy, cause: Cause) {
  if (!shrugs(e, cause) || nuclearFinish(s, e, cause)) return false;
  s.events.push({ type: 'clang', uid: e.uid });
  return true;
}

function crackShell(s: FuryState, e: Enemy, amount: number, cause: Cause) {
  if (amount < e.hp || !hardBoiled(s, e, cause)) return false;
  e.hp = 1;
  e.hard = true;
  s.events.push({ type: 'clang', uid: e.uid, shell: true });
  return true;
}

/** A first-tour encore doubles hoof damage. After a retry countdown the last
 * move already counts, so the rematch can end on a counter. @hot */
export function windedBoss(s: FuryState, e: Enemy) {
  return (
    e.kind === 'boss' &&
    s.stop >= LESSON_STOPS &&
    s.stop < circuitLength(s.route) &&
    hasAct(e.actor) &&
    e.count > bossAct(e.actor).moves.length + (s.checkpoint.tries ? 0 : 1)
  );
}

function impactDamage(s: FuryState, e: Enemy, amount: number, cause: Cause) {
  const contact = cause === 'kick' || cause === 'rampage' || cause === 'return';
  return contact && windedBoss(s, e) ? amount * 2 : amount;
}

function settleBlow(s: FuryState, e: Enemy, cause: Cause) {
  // The queued damage still counts after a nuke expires. Only a loaded
  // barrel can explode in its owner's hand at the ensuing knockout.
  if (e.intercepted && !e.ammo) delete e.intercepted;
  const answered = (e.bout || e.job) && answerBout(s, e, cause, PERCH);
  if (e.hp <= 0) return false;
  if (cause !== 'kick') excuse(s, e);
  if (!answered) rebuff(s, e);
  return true;
}

/**
 * Takes hit points off an attacker. Returns true when that killed it, so the
 * caller can decide what its body does next. A tin hat ignores it entirely.
 */
export function wound(
  s: FuryState,
  e: Enemy,
  amount: number,
  cause: Cause,
  grade: Grade,
  chain = 1,
) {
  if (deflects(s, e, cause) || hitsPanel(s, e, cause)) return false;
  if (makingEntrance(e)) {
    const damage = e.intercepted?.damage ?? 0;
    if (damage < e.hp)
      e.intercepted = { damage: damage + amount, cause, grade, chain };
    return false;
  }
  if (crackShell(s, e, amount, cause)) return false;
  e.hp -= impactDamage(s, e, amount, cause);
  if (settleBlow(s, e, cause)) return false;
  slay(s, e, cause, grade, chain);
  return true;
}

/** True for anything a blast can reach at all, tin hat or not. */
function exposed(e: Enemy) {
  return !bystander(e) && e.path.type !== 'arc';
}

/** Seconds between an explosion and its aftershock. */
const ECHO = 0.4;

function blastAt(
  s: FuryState,
  side: Side,
  d: number,
  radius: number,
  cause: Cause,
) {
  const caught = s.enemies.filter(
    (e) =>
      e.side === side &&
      Math.abs(e.d - d) <= radius &&
      (cause === 'gadget' ? visiblePrey(s, e) : exposed(e)),
  );
  return caught.filter((e) => !deflects(s, e, cause));
}

/**
 * Detonates at a distance on one side. Everything inside the radius takes two
 * damage, and any bomb caught in it goes off too. A `fresh` explosion can have
 * an aftershock; the aftershock itself cannot. Only one with a hoof for a
 * `cause` gets through a tin hat.
 */
export function explode(
  s: FuryState,
  side: Side,
  d: number,
  radius: number,
  fresh = true,
  cause: Cause = 'blast',
) {
  s.events.push({ type: 'blast', x: side * d, y: 40, r: radius });
  const follow = cause === 'gadget' ? cause : 'blast';
  if (fresh && s.mods.echo) {
    const echo: Strike = {
      at: s.time + ECHO,
      side,
      d,
      r: radius * 0.85,
      echo: true,
      cause: follow,
    };
    s.strikes.push(echo);
  }
  const caught = blastAt(s, side, d, radius, cause);
  let chain = 0;
  for (const e of caught) {
    if (!s.enemies.includes(e)) continue;
    chain += 1;
    if (e.kind === 'bomber') {
      slay(s, e, cause, 'good', chain);
      explode(s, side, e.d, radius, fresh, follow);
    } else wound(s, e, 2, cause, 'good', chain);
  }
}

/**
 * Kills every ordinary attacker in play, even a tin hat. A recovery also
 * clears stray drives, but a somersault keeps every launched body in play.
 */
export function purge(s: FuryState, cause: Cause) {
  const live = [...s.enemies];
  // The last knockout closes scoring. Crack only the banks the player kept in play.
  const won = cause !== 'detonation' && bossFightOver(s);
  for (const e of live) {
    const cash = won && isBank(e.actor) && e.flips < BANK_FLIPS;
    if (e.kind === 'boss' || (bystander(e) && !cash)) continue;
    slay(s, e, cause, 'good');
  }
  if (cause !== 'detonation')
    s.missiles = s.missiles.filter((m) => m.actor === 'gutterBall');
}
