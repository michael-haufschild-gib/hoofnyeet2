import { kickable } from '../combat/kick';
import { LESSON_STOPS } from '../tuning';
import { circuitLength } from '../content/worlds';
import { payCoins, perkFired } from '../combat/slay';
import type { FuryState, Rank } from '../types/types';

const BONUS: Record<Rank, number> = { S: 15, A: 8, B: 4, C: 1 };
const POINTS: Record<Rank, number> = { S: 3, A: 2, B: 1, C: 0 };
/** Marks for coming through unhurt, by hits taken. */
const UNHURT = [30, 15, 5];

/** The mastery hats, in the order a run earns them. */
export const HATS = [
  { id: 'sausage-crown', name: 'SAUSAGE CROWN' },
  { id: 'disco-skull', name: 'DISCO SKULL' },
  { id: 'brain-bonnet', name: 'BRAIN IN A JAR' },
  { id: 'hat-parasite', name: 'HEAD OF STATE' },
  { id: 'hat-aquarium', name: 'FISH TANK' },
  { id: 'hat-choir', name: 'SECOND OPINION' },
  { id: 'hat-godhead', name: 'HORSE OF THE APOCALYPSE' },
] as const;

/** Style points a hat costs. */
const HAT_PRICE = 3;
/** Hats a neck can carry. The last one of all is the crown. */
export const MAX_HATS = 10;

/** What the hat at a place in the pile is called. */
export function hatName(index: number) {
  if (index >= MAX_HATS - 1) return 'THE CROWN. YOU ARE THE HORSE NOW.';
  return HATS[index % HATS.length]?.name ?? '';
}

/** Hats on the pony's head for a number of style points. */
export function hatsWorn(style: number) {
  return Math.min(MAX_HATS, Math.floor(style / HAT_PRICE));
}

function firstChance(s: FuryState) {
  if (s.wave > 0 || s.tally.kills > s.checkpoint.tally.kills) return true;
  // Insurance makes a miss profitable as soon as anyone is on stage.
  for (const e of s.enemies)
    if (s.mods.whiffPay > 0 || (e.kind !== 'vip' && kickable(s, e, e.side)))
      return true;
  return false;
}

/** Judge either leg from the first opportunity, before a queued swing can remove it. */
export function judgeOpening(s: FuryState) {
  if (s.stop >= LESSON_STOPS || typeof s.judgedFrom === 'number') return;
  if (firstChance(s)) s.judgedFrom = s.tally.whiffs;
  else s.judgedFrom ??= 'practice';
}

/**
 * Marks out of 90 for the level being played: up to 40 for the share of kicks
 * that were PERFECT (three in four earns none), 30 for not getting hit and 20
 * for tricks. Kicking thin air after practice loses marks.
 */
export function levelMarks(s: FuryState) {
  const from = s.checkpoint.tally;
  const now = s.tally;
  const kicks = Math.max(1, now.hits - from.hits);
  const perfects = now.perfects - from.perfects;
  // Divide last so 19 of 20 pays exactly 32 marks at a grade boundary.
  const timing = Math.max(
    0,
    Math.min(40, (160 * perfects - 120 * kicks) / kicks),
  );
  const unhurt = UNHURT[now.hurts - from.hurts] ?? 0;
  const tricks = Math.min(20, (now.tricks - from.tricks) * 6);
  const start =
    s.judgedFrom === 'practice' ? now.whiffs : (s.judgedFrom ?? from.whiffs);
  return timing + unhurt + tricks - (now.whiffs - start) * 3;
}

/** The grade a number of marks earns. */
export function rankFor(marks: number): Rank {
  if (marks >= 78) return 'S';
  if (marks >= 58) return 'A';
  return marks >= 38 ? 'B' : 'C';
}

const LADDER: readonly Rank[] = ['C', 'B', 'A', 'S'];

/** A powdered wig moves the judges one letter up. */
function flattered(s: FuryState, grade: Rank): Rank {
  if (!s.mods.flatter || grade === 'S') return grade;
  perkFired(s, 'wig');
  return LADDER[LADDER.indexOf(grade) + 1] ?? grade;
}

/** Grades the level as its boss dies, pays the bonus and hands out hats. */
export function gradeLevel(s: FuryState) {
  const marks = levelMarks(s);
  const grade = flattered(s, rankFor(marks));
  s.rank = grade;
  const before = hatsWorn(s.tally.style);
  s.tally.style += POINTS[grade];
  const hats = hatsWorn(s.tally.style);
  // On the return tour the panel triples the premium above a C.
  const base = BONUS[grade];
  const late = s.stop >= circuitLength(s.route);
  // A whiff costs three marks. Keeping them pays one coin more than Whiff Insurance.
  const earned =
    late && grade !== 'C' ? Math.max(0, Math.floor(marks) - 25) : 0;
  const coins = late ? 1 + (base - 1) * 3 + 2 * earned : base;
  const points = earned * 4000;
  s.tally.score += points;
  payCoins(s, coins, 0, 120);
  s.events.push({
    type: 'rank',
    grade,
    coins,
    ...(points ? { points } : {}),
    hat: hats > before ? hats - 1 : null,
  });
}
