/** Announcer copy. Nothing here affects play. */

import { specialCost } from '../sim/types/special';
import type { Cause, FuryState, Rank } from '../sim/types/types';

const VERDICTS: Record<Rank, string> = {
  S: 'Disgusting. Do it again.',
  A: 'Stylish violence.',
  B: 'Messy, but it worked.',
  C: 'C for carnage.',
};

/** The judges grade style. A pony can walk away unscathed with a C. */
export function rankVerdict(s: FuryState, grade: Rank) {
  const from = s.checkpoint.tally;
  if (grade !== 'C' || s.tally.hurts > from.hurts) return VERDICTS[grade];
  return s.tally.whiffs > from.whiffs
    ? "Unhurt. Air's fucked."
    : 'Untouched. Judges on glue.';
}

const RULINGS = ['Guilty!', 'Ban it.', 'Encore!', 'Obscene.', 'No parole.'];

/** A paid page from this fight, or the feat that got the jury's attention. */
export function overtimeVerdict(s: FuryState, page: number) {
  if (page > 0) {
    const ruling = RULINGS[s.stop % RULINGS.length];
    return 'Power #' + String(page).padStart(2, '0') + '. ' + ruling;
  }
  const from = s.checkpoint.tally;
  if (s.tally.hurts === from.hurts) return 'No bruises. No alibi.';
  const tricks = s.tally.tricks - from.tricks;
  if (tricks > 1) return tricks + ' tricks. Show-off.';
  const perfects = s.tally.perfects - from.perfects;
  return perfects > 1 ? perfects + ' perfect kicks!' : undefined;
}

const STREAKS: readonly (readonly [number, string])[] = [
  [10, 'HOOFICIDE'],
  [25, 'YEET STREET'],
  [50, 'CRIMES AGAINST LIVESTOCK'],
  [75, 'GENEVA IS CALLING'],
  [100, 'CENTAUR OF ATTENTION'],
  [150, 'UNSTABLE GENIUS'],
  [200, 'HORSE OF THE APOCALYPSE'],
  [300, 'THE GLUE FACTORY FEARS YOU'],
  [400, 'NEIGH-PALM'],
  [500, 'PLEASE GO OUTSIDE'],
];

const COLLATERAL: readonly Cause[] = ['blast', 'gas', 'gadget', 'perk'];

const CHAINS = [
  '',
  '',
  'DOUBLE YEET',
  'TRIPLE YEET',
  'MEGA YEET',
  'YEETPOCALYPSE',
];

const OBITUARIES = [
  'Flattened by {name}.',
  'Cause of death: {name}.',
  '{name} sends their regards.',
  'Out-kicked by {name}. Embarrassing.',
  'Reduced to glue by {name}.',
  '{name} did not even slow down.',
  'Your insurance does not cover {name}.',
  'Last seen underneath {name}.',
];

const OUCHES = [
  'OUCH!',
  'OOF!',
  'MY SPLEEN!',
  'THAT WAS LOAD-BEARING!',
  'RUDE!',
];

const MONSTERS = [
  'YOU KICKED {name}?!',
  '{name} HAD A FAMILY',
  'NOT {name}, YOU ANIMAL',
];

const LAST_WORDS = [
  'TELL MY WIFE I',
  'TWO DAYS FROM RETIREMENT',
  'I JUST GOT HERE',
  'WORTH IT',
  'MEDIC?',
  'NOT THE FACE',
  'I HAD A COUPON',
  'MY ONLY SPLEEN',
  'I WAS THE GOOD TWIN',
  'CALL MY LAWYER',
  'AT LEAST IT WAS QUICK',
  'MOTHER WAS RIGHT',
];

const BODY_COUNTS: readonly (readonly [number, string])[] = [
  [100, 'THE VET IS CONCERNED'],
  [250, 'A LOCAL RECORD'],
  [500, 'THE HAGUE HAS QUESTIONS'],
  [1000, 'A STATISTICAL ANOMALY'],
  [2000, 'FARMING IS OVER'],
  [3500, 'THE OCEAN IS JEALOUS'],
  [5000, 'SEEK HELP'],
  [7500, 'OKAY, WE GET IT'],
  [10000, 'THERE IS NOBODY LEFT TO TELL'],
];

/**
 * The remark for a run's body count going from `before` to `after`, when
 * that passes a round number worth remarking on.
 */
export function bodyCount(before: number, after: number) {
  const passed = BODY_COUNTS.filter(([n]) => before < n && after >= n).pop();
  if (!passed) return null;
  const [count, remark] = passed;
  return { title: count.toLocaleString('en-US') + ' BODIES', sub: remark };
}

const TIPS = [
  'Aim for the glowing spot. Leave hoofprints on the family tree.',
  'A pad lights up the moment before somebody arrives on that side.',
  'A PERFECT kick can turn a sheep into a bowling ball.',
  'Mash both kicks at once. Buttercup has four legs for a fucking reason.',
  'They cannot hurt you if they are paste.',
  'The VIP is not your enemy. The VIP has a lawyer.',
  'The crowd paid to be here. No refunds.',
  (stop: number) =>
    'Land ' +
    specialCost(stop) +
    ' kicks to charge SPECIAL. Miss the whole herd? Keep the charge.',
  'AUTO full? Kick toward some poor bastard. No extra button.',
  'The pause menu is the only safe place.',
  'The sun started it.',
  'Miss a kick? Combo’s toast. RAGE stays put.',
  'Nobody has ever read the safety sign and lived.',
];

/** Advice for the pause menu, some of it useful. */
export function pauseTip(n: number, stop = 0) {
  const tip = TIPS[Math.abs(Math.floor(n)) % TIPS.length];
  return typeof tip === 'function' ? tip(stop) : (tip ?? '');
}

function opener(s: FuryState) {
  if (s.stop < 30 || s.meter.scored?.length) return;
  const bench = s.checkpoint.resting;
  const hoof = !bench?.some((m) => m.code === 'LLRR.LL');
  const yeet = !bench?.some((m) => m.code === 'LLRR.RR');
  if (hoof && yeet)
    return 'Open with POWER #01 or #02. Save the long bastards for cover.';
  if (hoof)
    return 'Open with #01. HOOF HOOF POWER SPECIAL. Timing in Pause → Moves.';
  if (yeet)
    return 'Open with #02. YEET YEET POWER SPECIAL. Timing in Pause → Moves.';
  return 'Both quick POWERS need a nap. Pause → Moves shows who’s up.';
}

/** What the coroner would like whoever tries the level again to know. */
export function coronersNote(s: FuryState) {
  const start = opener(s);
  if (start) return start;
  const from = s.checkpoint.tally;
  const whiffs = s.tally.whiffs - from.whiffs;
  const kicks = s.tally.hits - from.hits;
  const perfects = s.tally.perfects - from.perfects;
  if (whiffs > Math.max(6, kicks))
    return (
      'You kicked thin air ' +
      whiffs +
      ' times. Air is fucking dead. Try the glowing spot.'
    );
  if (kicks < 6)
    return 'A pad lights up just before somebody arrives on that side.';
  if (s.enemies.some((e) => e.kind === 'boss'))
    return 'A boss is the same job, only bigger: kick what reaches the glowing spot.';
  if (perfects * 2 < kicks)
    return 'Kick a touch later. A PERFECT kick bowls bastards into their mates.';
  return pauseTip(s.tally.deaths + s.stop, s.stop);
}

/** What somebody gets out before they leave the stage. */
export function lastWords(roll: number) {
  return LAST_WORDS[Math.floor(roll * LAST_WORDS.length)] ?? 'OH NO';
}

const VIGILS = [
  'ANY MINUTE NOW',
  "DON'T MIND ME",
  'I CAN WAIT',
  'TAKE YOUR TIME',
  'JUST BROWSING',
];

/** What the reaper says when it turns up to watch. */
export function vigil(roll: number) {
  return VIGILS[Math.floor(roll * VIGILS.length)] ?? 'SOON';
}

/** The announcer's title for reaching a streak of `n`. */
export function streakTitle(n: number) {
  return STREAKS.find(([count]) => count === n)?.[1] ?? n + ' COMBO';
}

/** Collateral pays its chain bonus, but gets its punchline at the impact. */
export function chainTitle(chain: number, cause: Cause) {
  const title = CHAINS[Math.min(chain, CHAINS.length - 1)];
  return title && !COLLATERAL.includes(cause) ? title : '';
}

function fill(template: string, name: string) {
  return template.replace('{name}', name);
}

/** One line for the results card, naming whoever finished the pony. */
export function obituary(name: string, roll: number) {
  const line = OBITUARIES[Math.floor(roll * OBITUARIES.length)] ?? 'Dead.';
  const text = fill(line, name);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** What the pony says when it loses a heart. */
export function ouch(roll: number) {
  return OUCHES[Math.floor(roll * OUCHES.length)] ?? 'OUCH!';
}

/** The scolding for kicking someone who was only passing through. */
export function scolding(name: string, roll: number) {
  const line = MONSTERS[Math.floor(roll * MONSTERS.length)] ?? '{name}?!';
  return fill(line, name.toUpperCase());
}
