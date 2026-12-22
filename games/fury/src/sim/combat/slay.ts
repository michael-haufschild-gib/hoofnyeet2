import { bossAmmo } from '../content/realms';
import { CIRCUIT } from '../content/worlds';
import { pityFor } from '../types/career';
import { POWER_STOP } from '../types/footwork';
import { isSprung } from '../content/venues';
import { isBank } from '../content/roster';
import {
  beforeDeadline,
  GLAZE_CAP,
  HEAVY_FROM,
  NEVER,
  RAMPAGE_TIME,
  RUSH_STOPS,
  REACH,
  STEP,
} from '../tuning';
import type { PerkId } from '../types/perk-ids';
import type {
  Cause,
  Enemy,
  EnemyKind,
  FuryEvent,
  FuryState,
  Grade,
} from '../types/types';

/** Kills that count as yeeting like a boss: a body kicked into more bodies. */
const BOWLED: readonly Cause[] = ['drive', 'return', 'trick'];

/** Only a direct kick can claim a prize or ruin a VIP's day. */
export function bystander(e: Pick<Enemy, 'kind'>) {
  return e.kind === 'vip' || e.kind === 'pinata';
}

/** Only the crowd rolls up in the wake. Bosses, ammunition and prizes keep their own exits. */
export function wheelPassenger(e: Pick<Enemy, 'kind'>) {
  return !bystander(e) && e.kind !== 'boss' && e.kind !== 'shot';
}

/** Points a kill is worth before combo, grade and chain multipliers. */
const BOUNTY: Record<EnemyKind, number> = {
  grunt: 100,
  bearer: 100,
  spring: 100,
  tandem: 100,
  bellows: 100,
  runner: 150,
  tank: 300,
  flyer: 150,
  dodger: 250,
  bomber: 150,
  thrower: 300,
  shot: 50,
  vip: 0,
  pinata: 500,
  boss: 5000,
};

/** Coins a kill drops outright, before the every-sixth-kill bonus. */
const PURSE: Partial<Record<EnemyKind, number>> = {
  tank: 2,
  thrower: 2,
  pinata: 2,
  boss: 25,
};

/**
 * Seconds a swing stays forgiven after its target was taken away: as long as
 * it takes to notice and call off a tap that was already on its way.
 */
const FORGIVE = 0.45;

/**
 * Something other than the player's kick has dealt with an attacker they may
 * already be swinging at. That swing is not a whiff.
 */
export function excuse(s: FuryState, e: Enemy) {
  if (e.d > REACH + e.v * FORGIVE) return;
  // A helper can strike on the same tick as a hurt. Keep the longer allowance.
  s.pony.excused[e.side] = Math.max(s.pony.excused[e.side], s.time + FORGIVE);
}

/** Tells the show a held perk has just done its thing. */
export function perkFired(s: FuryState, perk: PerkId) {
  s.events.push({ type: 'proc', perk });
}

/** True while the pony tramples attackers other than bosses. */
export function rampage(s: FuryState, at = s.time) {
  return !s.meter.opening && beforeDeadline(at, s.meter.until);
}

/** Feeds the power meter; a full meter arms the super for the next tap. */
export function stokeMeter(s: FuryState, amount: number) {
  const power = s.meter;
  if (rampage(s) || power.armed || amount <= 0) return;
  power.meter = Math.min(1, power.meter + amount * s.mods.furyGain);
  if (power.meter < 1) return;
  power.armed = true;
  s.events.push({ type: 'armed', weapon: power.weapon });
}

/** Open a fresh retaliation window without crediting a kick from the old tape. */
export function startRampage(s: FuryState, seconds: number) {
  const power = s.meter;
  power.stretch = 0;
  delete power.passenger;
  s.tape.length = 0;
  power.until = s.time + seconds;
  s.events.push({ type: 'rampage', on: true });
}

/** One landed swing keeps both lanes open for retaliation for two seconds. */
export function landedRecently(s: FuryState) {
  const last = s.pony.connectedTick;
  return last !== undefined && s.step - last <= Math.round(2 / STEP);
}

/** Credit one swing, however many passengers or collateral kills it pays for. */
function glaze(s: FuryState) {
  const power = s.meter;
  const more = Math.min(s.mods.glaze, GLAZE_CAP - power.stretch);
  if (!rampage(s) || more <= 0) return;
  power.stretch += more;
  power.until += more;
}

/**
 * Bank style towards a Rampage. A full bar normally fires on the same hit.
 * The early levels have few bodies to work with, so each counts for more.
 */
export function stokeRage(s: FuryState, amount: number) {
  const power = s.meter;
  if (power.opening || rampage(s) || power.rage >= 1) return;
  const lessons = Math.max(0, POWER_STOP - s.stop);
  const eager = 0.4 * (1 + (2 + lessons * 0.75) / (1 + s.stop));
  power.rage = Math.min(1, power.rage + amount * eager * s.mods.rageGain);
  igniteRage(s);
}

/** Light a newly earned meter or the next bill's paid opening. */
export function igniteRage(s: FuryState) {
  if (s.meter.opening || s.meter.rage < 1 || rampage(s)) return;
  // A return and a single perfect buck can retire the early headliner.
  // Keep that last bell from eating a whole rush during the curtain call.
  if (
    s.stop < RUSH_STOPS &&
    s.phase === 'boss' &&
    !s.enemies.some((e) => e.kind === 'boss' && e.hp > 3)
  )
    return;
  s.meter.rage = 0;
  startRampage(s, RAMPAGE_TIME * s.mods.furyTime);
}

/** A prize after the pony's coin multiplier, as paid and announced. */
export function coinAmount(s: FuryState, n: number) {
  return Math.round(n * s.mods.coins);
}

/** Pays coins at a spot in the world. */
export function payCoins(s: FuryState, n: number, x: number, y: number) {
  const amount = coinAmount(s, n);
  if (amount <= 0) return 0;
  s.tally.coins += amount;
  s.events.push({ type: 'coins', n: amount, x, y });
  return amount;
}

/** Three pins from one ball, or a toothy kiss between the ears. */
export function jackpot(s: FuryState, prize: 'kiss' | 'strike', x: number) {
  const y = prize === 'kiss' ? 196 : 132;
  const coins = payCoins(s, 12, x, y);
  s.events.push({ type: 'jackpot', prize, x, y, coins });
}

function killPoints(s: FuryState, bounty: number, grade: Grade, chain: number) {
  const combo = 1 + Math.min(s.tally.combo, 60) * 0.05;
  const timing = grade === 'perfect' ? 2 : 1;
  const bowling = 1 + (Math.min(chain, 9) - 1) * 0.5;
  const madness = 1 + s.muts.length * 0.1;
  const raw = bounty * combo * timing * bowling * s.mods.score * madness;
  return Math.round(raw / 10) * 10;
}

/** Six passengers can cross a payout threshold before their mount hits the ground. */
function dividends(s: FuryState, count: number) {
  const kills = s.tally.kills;
  const bonus = Math.floor(kills / 6) - Math.floor((kills - count) / 6);
  return bonus + (s.mods.teeth ? count : 0);
}

function dropCoins(s: FuryState, e: Enemy) {
  const purse = isBank(e.actor)
    ? 10
    : isSprung(e.actor)
      ? 1
      : (PURSE[e.kind] ?? 0);
  payCoins(s, purse + dividends(s, 1), e.x, e.y + 60);
}

/** One physical spill, one cue and one purse, even for the whole top deck. */
export function unseat(
  s: FuryState,
  e: Enemy,
  cause: Cause,
  clean: boolean,
  keep = 0,
) {
  const count = (e.riders ?? 0) - keep;
  if (count <= 0) return;
  if (keep) e.riders = keep;
  else delete e.riders;
  const points =
    count * killPoints(s, BOUNTY.grunt, clean ? 'perfect' : 'good', 1);
  s.tally.kills += count;
  s.tally.score += points;
  const { uid, side, x, y } = e;
  s.events.push({
    type: 'scatter',
    uid,
    side,
    x,
    y,
    count,
    points,
    cause,
    clean,
  });
  payCoins(s, dividends(s, count) + (clean ? count * 4 : 0), x, y + 104);
}

function bankVictim(s: FuryState, e: Enemy, grade: Grade, chain: number) {
  const bounty = isSprung(e.actor) ? BOUNTY.grunt : BOUNTY[e.kind];
  const points = e.kind === 'vip' ? 0 : killPoints(s, bounty, grade, chain);
  s.tally.score += points;
  s.tally.kills += 1;
  if (rampage(s) && wheelPassenger(e) && landedRecently(s))
    s.meter.passenger ??= e.actor;
  if (e.kind === 'boss') s.tally.bosses += 1;
  return points;
}

function duelImpact(
  s: FuryState,
  e: Enemy,
): Extract<FuryEvent, { type: 'kill' }>['duel'] {
  if (!s.duel || e.kind !== 'boss') return undefined;
  const first = s.enemies.some((other) => other.kind === 'boss');
  return { stage: first ? 'rail' : 'clash', tick: s.step };
}

/**
 * Removes an attacker from play and banks everything its death is worth.
 * `chain` is its place in a multi-kill, starting at 1.
 */
export function slay(
  s: FuryState,
  e: Enemy,
  cause: Cause,
  grade: Grade,
  chain = 1,
) {
  const index = s.enemies.indexOf(e);
  if (index < 0) return;
  if (e.riders) unseat(s, e, cause, false);
  s.enemies.splice(index, 1);
  if (cause !== 'kick') excuse(s, e);
  const points = bankVictim(s, e, grade, chain);
  const duel = duelImpact(s, e);
  s.events.push({
    type: 'kill',
    ...(duel ? { duel } : {}),
    ...(e.intercepted ? { backfire: bossAmmo(e.actor) } : {}),
    uid: e.uid,
    actor: e.actor,
    kind: e.kind,
    side: e.side,
    x: e.x,
    y: e.y,
    cause,
    grade,
    chain,
    points,
  });
  dropCoins(s, e);
  if (chain <= 1 || cause === 'super') return;
  stokeMeter(s, 0.012);
  if (BOWLED.includes(cause)) stokeRage(s, 0.014);
}

/** Break the streak and trick pattern. Banked Rage survives a broken combo. */
export function breakCombo(s: FuryState) {
  if (s.tally.combo >= 5) s.events.push({ type: 'broken', n: s.tally.combo });
  s.tally.combo = 0;
  s.tape.length = 0;
}

const MILESTONES = [10, 25, 50, 75, 100, 150, 200, 300, 400, 500];

function weddingGift(s: FuryState) {
  if (!s.mods.crash || rampage(s) || s.meter.rage === 1) return;
  if (s.tally.perfects !== s.checkpoint.tally.perfects + 3) return;
  s.meter.rage = Math.min(1, s.meter.rage + s.mods.crash);
  perkFired(s, 'vows');
}

// Once recovery slows in the third circuit, landing a kick buys back
// part of the longer wait. This help ends when heavy blows begin.
function practiceCredit(stop: number) {
  const thirdTour = Math.max(0, stop - 2 * CIRCUIT);
  const lessons = Math.min(2 + thirdTour, 2 * (HEAVY_FROM - stop));
  return 0.625 * Math.max(0, POWER_STOP - stop, lessons);
}

/** A connected kick counts once towards the streak and recovery, even in a cleave. */
export function growCombo(s: FuryState, grade: Grade) {
  const pony = s.pony;
  pony.connectedTick = s.step;
  if (grade === 'perfect') {
    s.tally.perfects += 1;
    weddingGift(s);
  }
  if (pony.hearts < pony.maxHearts && pony.mendAt !== NEVER) {
    const { tries, tally } = s.checkpoint;
    const pity = s.stop < CIRCUIT ? pityFor(Math.min(tries, tally.deaths)) : 0;
    const beats = grade === 'perfect' ? 3 : 2;
    pony.mendAt -= s.grid.beat * (beats + pity * 0.25) + practiceCredit(s.stop);
  }
  glaze(s);
  igniteRage(s);
  s.tally.combo += 1;
  s.tally.hits += 1;
  s.tally.bestCombo = Math.max(s.tally.bestCombo, s.tally.combo);
  if (MILESTONES.includes(s.tally.combo))
    s.events.push({ type: 'combo', n: s.tally.combo });
}
