import { explode, wound } from '../combat/blast';
import { bystander, slay, stokeMeter, stokeRage } from '../combat/slay';
import { STRIKE } from '../tuning';
import type { FuryState, Grade, Side, TrickId } from '../types/types';

/**
 * Finishers. A run of PERFECT kicks sets one off when the sides it was kicked
 * on make the pattern: three the same, two and two, or strict alternation.
 */
export const TRICKS: Record<TrickId, { name: string; cry: string }> = {
  jackhammer: { name: 'JACKHAMMER', cry: 'SAME SIDE. THREE TIMES. RUDE.' },
  scissor: { name: 'SCISSOR KICK', cry: 'LEFT RIGHT LEFT RIGHT GOODNIGHT' },
  nado: { name: 'HOOFNADO', cry: 'THE TWO-STEP OF DOOM' },
  riverdance: {
    name: 'RIVERDANCE OF DEATH',
    cry: 'EIGHT PERFECT. NOBODY LEFT.',
  },
};

/** Length of the run of same-side kicks the tape ends in. */
function sameRun(tape: readonly Side[]) {
  let run = 0;
  for (let i = tape.length - 1; i >= 0 && tape[i] === tape.at(-1); i -= 1)
    run += 1;
  return run;
}

/** Length of the run of alternating kicks the tape ends in. */
function alternating(tape: readonly Side[]) {
  let run = Math.min(1, tape.length);
  for (let i = tape.length - 1; i > 0 && tape[i] !== tape[i - 1]; i -= 1)
    run += 1;
  return run;
}

/** The trick the newest kick on a tape completes, if any. */
function completed(tape: readonly Side[]): TrickId | null {
  if (sameRun(tape) === 3) return 'jackhammer';
  const swaps = alternating(tape);
  if (swaps === 8) return 'riverdance';
  if (swaps === 4) return 'scissor';
  const [a, b, c, d] = tape.slice(-4);
  if (tape.length >= 4 && a === b && c === d && b !== c) return 'nado';
  return null;
}

/** The trick one more PERFECT kick on `side` would set off, if any. */
export function trickAfter(tape: readonly Side[], side: Side) {
  return completed([...tape, side]);
}

function sweep(s: FuryState, reach: number, bossDamage: number) {
  let chain = 0;
  const caught = s.enemies.filter(
    (e) => !bystander(e) && !e.crossed && e.d <= reach,
  );
  for (const e of caught) {
    if (e.kind === 'boss') {
      wound(s, e, bossDamage, 'trick', 'perfect');
      continue;
    }
    chain += 1;
    slay(s, e, 'trick', 'perfect', Math.min(chain, 9));
  }
}

/** A hoof the size of a bus goes down one lane and does not stop. */
function jackhammer(s: FuryState, side: Side) {
  s.uid += 1;
  s.missiles.push({
    uid: s.uid,
    kind: 'drive',
    side,
    d: STRIKE,
    end: 460,
    pierce: 30,
    chain: 1,
    big: true,
    bounced: true,
    actor: 'sheep',
    cause: 'trick',
  });
}

function scissor(s: FuryState) {
  explode(s, -1, 150, 150, true, 'trick');
  explode(s, 1, 150, 150, true, 'trick');
}

const FIRE: Record<TrickId, (s: FuryState, side: Side) => void> = {
  jackhammer,
  scissor,
  nado: (s) => sweep(s, 400, 2),
  riverdance: (s) => sweep(s, 2000, 4),
};

/**
 * Records one connected kick on the tape and sets off the trick it completes.
 * Anything short of PERFECT wipes the tape, unless a feather says otherwise.
 */
export function noteKick(s: FuryState, side: Side, grade: Grade) {
  if (grade !== 'perfect' && !s.mods.sloppy) {
    s.tape.length = 0;
    return;
  }
  s.tape.push(side);
  if (s.tape.length > 8) s.tape.shift();
  const trick = completed(s.tape);
  if (!trick) return;
  if (trick !== 'scissor') s.tape.length = 0;
  s.tally.tricks += 1;
  if (s.gadgets.length) s.crewAt = Math.max(s.crewAt ?? 0, s.time + 1.3);
  s.events.push({ type: 'trick', id: trick, side });
  FIRE[trick](s, side);
  stokeRage(s, 0.03);
  stokeMeter(s, s.mods.trickFury);
}
