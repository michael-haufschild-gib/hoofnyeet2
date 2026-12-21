import { realmAt } from '../content/realms';
import type { ActorId } from '../content/roster';
import { draws } from '../draws';
import { LESSON_STOPS, STEP } from '../tuning';
import type { FuryState, Note, Side } from '../types/types';

type Challenge = 'kiss' | 'strike';

/** Keep an entire kiss, or the ball and at least the first two pins, within a phone's width. */
const APPROACH = 260;
const PIN_GAP = 0.24;

/** Surprise order in the first five levels, then one of each plus a breather in each six. */
export function sideshowTicket(
  s: Pick<FuryState, 'seed' | 'stop'>,
): Challenge | null {
  const odd = s.stop / 2 - 1;
  const block = odd < 2 ? 0 : Math.floor((odd - 2) / 3) + 1;
  const draw = draws(s.seed, 'fury:sideshow', block, 0);
  const first = draw() < 0.5 ? 'kiss' : 'strike';
  const second = first === 'kiss' ? 'strike' : 'kiss';
  if (block === 0) return odd === 0 ? first : second;
  const slot = (odd - 2 + Math.floor(3 * draw())) % 3;
  if (slot === 2) return null;
  return slot === 0 ? first : second;
}

function other(side: Side) {
  return side === 1 ? -1 : 1;
}

/** The timed slot in the kiss or skittles lane least likely to put a VIP in the way. */
function clearance(n: Note, at: number, side: Side, prize: Challenge) {
  if (prize === 'strike' && n.side !== side) return 240;
  // Quantise from the same side of a half-step on a long run's clock and Again's.
  const late = Math.round((n.at - at) / STEP + 1e-6);
  const tail = prize === 'strike' ? 38 : 0;
  const distance = Math.max(-late, late - tail);
  return n.kind === 'vip' ? distance - 125 : distance;
}

function opening(notes: Note[], start: number, s: FuryState, prize: Challenge) {
  const left = draws(s.seed, 'fury:sideshow', s.stop, s.wave)() < 0.5;
  const initial: Side = left ? -1 : 1;
  const best = { side: initial, at: start, gap: -1000 };
  const sides: Side[] =
    prize === 'kiss' ? [initial] : [initial, other(initial)];
  for (const side of sides) {
    for (let beat = 6; beat <= 13; beat += 0.5) {
      const at = start + beat * s.grid.beat;
      const gap = Math.min(...notes.map((n) => clearance(n, at, side, prize)));
      if (gap > best.gap) Object.assign(best, { side, at, gap });
    }
  }
  return best;
}

function prize(actor: ActorId, side: Side, at: number): Note {
  return {
    at,
    side,
    kind: 'pinata',
    actor,
    v: APPROACH,
    hp: 1,
    flips: 0,
    ammo: 0,
    cloak: false,
    wait: false,
    size: 1,
  };
}

function thirdBank(s: FuryState) {
  if (s.stop < 9) return false;
  return s.stop === 9 || draws(s.seed, 'fury:sideshow', s.stop)() < 0.6;
}

function litter(s: FuryState, notes: Note[], first: Note) {
  first.v = Math.min(300, first.v);
  // A solo bank in the fourth stop gets traffic after the first return.
  if (s.stop < LESSON_STOPS) return;
  const triple = thirdBank(s);
  const { at, side } = first;
  const { beat } = s.grid;
  const far = other(side);
  if (s.stop >= 5)
    notes.push({
      ...first,
      actor: 'biggles',
      side: triple ? far : side,
      at: at + (triple ? 0.5 : 1) * beat,
    });
  if (triple)
    notes.push({ ...first, actor: 'brunnhilde', at: at + 1.5 * beat });
  const grunts = realmAt(s.route, s.stop).cast.grunt;
  const traffic = { ...first, kind: 'grunt', flips: 0 } as const;
  notes.push(
    { ...traffic, side: far, actor: grunts[0] ?? 'sheep', at: at + 3 * beat },
    { ...traffic, actor: grunts[1] ?? 'sheep', at: at + 5 * beat },
  );
}

/** Add an optional payday to a finished chart, before anyone walks on from SPAWN. */
export function sideshow(s: FuryState, notes: Note[], start: number) {
  if (s.wave !== 1 || s.stop === 0) return;
  const bank = notes.find((n) => n.actor === 'piggy');
  if (bank) {
    litter(s, notes, bank);
    return;
  }
  const act = sideshowTicket(s);
  if (!act) return;
  const { side, at } = opening(notes, start, s, act);
  if (act === 'kiss') {
    notes.push(prize('braces', side, at), prize('frenchie', other(side), at));
    return;
  }
  notes.push(prize('gutterBall', side, at));
  for (let pin = 1; pin <= 3; pin++)
    notes.push(prize('pulletPin', side, at + pin * PIN_GAP));
}
