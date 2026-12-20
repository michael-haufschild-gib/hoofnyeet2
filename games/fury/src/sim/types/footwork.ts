import type { DeepReadonly } from '../../../../../packages/core/src/index';
import { draws } from '../draws';
import { STEP } from '../tuning';

/** Stable family identifiers for the printed command catalogue. */
export const FOOT_STARTS = [
  'LLRR',
  'LRRL',
  'LLRLR',
  'LRLRL',
  'LLRRX',
  'LRLLX',
  'LLXLL',
  'LLXRR',
  'LRXLL',
  'LRXRR',
] as const;
/** Stable entries within each family, independent of the physical score. */
export const FOOT_ENDS = ['LL', 'RR', 'LLR', 'LRL', 'RX'] as const;
type Setup = (typeof FOOT_STARTS)[number];
type Ending = (typeof FOOT_ENDS)[number];

/** -1 is the left of the pony (the HOOF pad), 1 the right (the YEET pad). */
export type Side = -1 | 1;

/** Four physical buttons. P and L share the left thumb, R and S the right. */
export type FootPad = 'L' | 'R' | 'P' | 'S';

/** Two fresh downs inside the pairing window. Both presses remain in the log. */
export type FootOverlap = { key: FootPad; held: FootPad };

/** Real S down waits for a possible SP. 'S' completes a solo tap in one step. */
export type FootAction = FootPad | FootOverlap | 'sDown' | 'sUp' | 'cancel';

/** One fresh down. A paired edge names the button that came first. */
export interface FootPress {
  readonly key: FootPad;
  readonly held?: FootPad;
  /** An attempt during another show protects the bank but cannot start a new score. */
  readonly duringShow?: true;
  readonly tick: number;
}

/** Stable move identity independent of execution side and menu order. */
export type FootCode = `${Setup}.${Ending}`;

/** Base time until the same command can perform again. */
export const COMMAND_REST_TICKS = Math.round(14 / STEP);

/** Add one second every six levels in the last stretch, up to 24 seconds at 200. */
export function commandRestTicks(stop: number) {
  const extra = Math.min(10, Math.max(0, Math.floor((stop + 1 - 140) / 6)));
  return COMMAND_REST_TICKS + extra * Math.round(1 / STEP);
}

/** Prior performances retained in order, including repeats. */
export const RECENT_COMMANDS = 49;

/** After the hundredth stop, a fan can take the extra blow from a heavy charge. */
export const FAN_STOP = 100;

/** First stop with a move in the book. */
export const POWER_STOP = 19;

/** The first lesson arrives between the nineteenth and twentieth fights. */
export function powerAvailable(stop: number) {
  return stop >= POWER_STOP;
}

/** Number of consecutive entries earned in the printed book.
 * Only the run seed sets the gaps. A reroll, death or different fight never moves a lesson.
 */
export function powerCount(seed: number, stop: number) {
  if (!powerAvailable(stop)) return 0;
  const total = FOOT_STARTS.length * FOOT_ENDS.length;
  if (stop >= POWER_STOP + 5 * (total - 1)) return total;
  const lessons = draws(seed, 'power-post');
  let due = POWER_STOP;
  let earned = 1;
  while (earned < total) {
    due += 2 + Math.floor(lessons() * 4);
    if (due > stop) break;
    earned++;
  }
  return earned;
}

/** A smaller touring book leaves at least one third of its acts fresh, up to six. */
export function crowdSpan(stop: number, seed: number) {
  if (stop < 40) return 0;
  const count = powerCount(seed, stop);
  const limit = count - Math.min(6, Math.ceil(count / 3));
  return Math.min(limit, Math.floor((stop - 38) * 0.6));
}

/** Intervening receipts before end, excluding the move itself when it already paid. @hot */
export function encoreGap(
  recent: readonly FootCode[] | undefined,
  code: FootCode,
  end: number,
) {
  if (!recent || end <= 0) return RECENT_COMMANDS;
  const previous = recent.lastIndexOf(code, end - 1);
  return previous < 0 ? RECENT_COMMANDS : end - previous - 1;
}

/** How many paid repeats until this crowd stops shielding a full-strength pony. @hot */
export function fanMail(
  s: DeepReadonly<{
    seed: number;
    stop: number;
    pony: { hearts: number; maxHearts: number };
    tally: { recent?: FootCode[] };
  }>,
): number {
  const { hearts, maxHearts } = s.pony;
  const recent = s.tally.recent;
  if (s.stop < FAN_STOP || hearts <= 2 || hearts < maxHearts || !recent)
    return 0;
  const span = crowdSpan(s.stop, s.seed);
  for (let back = 1; back <= 3; back++) {
    const end = recent.length - back;
    if (end < 0) break;
    const code = recent[end];
    if (code && encoreGap(recent, code, end) >= span) return 4 - back;
  }
  return 0;
}

/** Remaining active combat ticks for one move, shared by both chord orders. */
export interface CommandRest {
  code: FootCode;
  ticks: number;
}

/** A recognized command follows the attack through the last tick of cover. */
export interface FootMark {
  readonly code: FootCode;
  readonly side: Side;
}

/** Ordered inputs. Joined letters are one two-button press. */
export const FOOT_SCORES: Readonly<Record<FootCode, string>> = {
  'LLRR.LL': 'L L P S',
  'LLRR.RR': 'R R P S',
  'LLRR.LLR': 'L L P R P R SP S',
  'LLRR.LRL': 'L L P R LR P S',
  'LLRR.RX': 'L L P RP L P S',

  'LRRL.LL': 'R L R P L R S',
  'LRRL.RR': 'L R R L P R S',
  'LRRL.LLR': 'R R L P RP R S',
  'LRRL.LRL': 'R L P LR P L S',
  'LRRL.RX': 'L R R P LR P L S',

  'LLRLR.LL': 'L P R L R RP L S',
  'LLRLR.RR': 'L P R R LR P S',
  'LLRLR.LLR': 'L P R LR L R SP S',
  'LLRLR.LRL': 'L P R RP L P R L S',
  'LLRLR.RX': 'L P R RP P L SP S',

  'LRLRL.LL': 'R P L P L LR P S',
  'LRLRL.RR': 'R P R L RP P S',
  'LRLRL.LLR': 'R P L RP R P L S',
  'LRLRL.LRL': 'R P R LR L R P S',
  'LRLRL.RX': 'R P L RP L SP R S',

  'LLRRX.LL': 'LR L R P R RP L S',
  'LLRRX.RR': 'LR R L P L SP S',
  'LLRRX.LLR': 'LR L R P RP L R SP S',
  'LLRRX.LRL': 'LR L R P RP P LR P L S',
  'LLRRX.RX': 'LR R P L SP R RP L S',

  'LRLLX.LL': 'RP L R P R LR P S',
  'LRLLX.RR': 'RP R L LR P L S',
  'LRLLX.LLR': 'RP L P P LR P RP SP S',
  'LRLLX.LRL': 'RP L R LR P L L RP S',
  'LRLLX.RX': 'RP R L P SP LR P R S',

  'LLXLL.LL': 'L L LR P R L SP S',
  'LLXLL.RR': 'L L LR L RP P R S',
  'LLXLL.LLR': 'L L LR P R RP LR P L S',
  'LLXLL.LRL': 'L L LR P SP R L RP S',
  'LLXLL.RX': 'L L LR RP L SP P LR S',

  'LLXRR.LL': 'R R RP L R SP P S',
  'LLXRR.RR': 'R R RP LR P R L S',
  'LLXRR.LLR': 'R R RP L P LR P SP S',
  'LLXRR.LRL': 'R R RP LR R L SP R P S',
  'LLXRR.RX': 'L R RP P LR L RP SP S',

  'LRXLL.LL': 'P L LR R P RP L S',
  'LRXLL.RR': 'P L R RP L LR P S',
  'LRXLL.LLR': 'P L LR R RP L LR SP S',
  'LRXLL.LRL': 'P L R RP P LR P SP S',
  'LRXLL.RX': 'P L LR RP P SP L LR P S',

  'LRXRR.LL': 'P R RP L P LR R S',
  'LRXRR.RR': 'P R LR R P L SP S',
  'LRXRR.LLR': 'P R RP L P LR R RP P S',
  'LRXRR.LRL': 'P R LR RP L P SP L S',
  'LRXRR.RX': 'P R RP LR SP P LR SP S',
};
