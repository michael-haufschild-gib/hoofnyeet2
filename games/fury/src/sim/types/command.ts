import type { FootCode, FootMark } from './footwork';

type Count = number | 'all';
type Tier = 1 | 2 | 3 | 4 | 5;

/** Hit on a fixed tick from the S press. Sides follow a left opening, zero reaches both lanes. */
export interface CommandStrike {
  readonly tick: number;
  readonly side: -1 | 0 | 1;
  readonly reach: number;
  readonly count: Count;
}

/** Duration includes the final attack tick. The regular second of cover starts next tick. */
export interface CommandShow {
  readonly tier: Tier;
  readonly ticks: number;
  readonly limit: Count;
  readonly strikes: readonly CommandStrike[];
}

/** The actual victim's strike and place within it, both zero based. */
export interface CommandHit extends FootMark {
  readonly strike: number;
  readonly order: number;
}

function left(tick: number, reach: number, count = 1): CommandStrike {
  return { tick, side: -1, reach, count };
}

function right(tick: number, reach: number, count = 1): CommandStrike {
  return { tick, side: 1, reach, count };
}

function both(tick: number, reach: number, count: Count): CommandStrike {
  return { tick, side: 0, reach, count };
}

function show(tier: Tier, ...strikes: CommandStrike[]): CommandShow {
  const end = strikes.at(-1);
  if (!end) throw new Error('A command needs a payoff');
  return {
    tier,
    ticks: end.tick + 1,
    limit: tier === 5 ? 'all' : tier + 2,
    strikes,
  };
}

// Set the timing once for both live contact and the performer. A missed
// beat stays empty instead of silently moving its targets into the next.
const SCORE: Readonly<Record<FootCode, CommandShow>> = {
  'LLRR.LL': show(1, left(46, 177), left(167, 330, 2)),
  'LLRR.RR': show(1, right(38, 172), right(74, 240), right(171, 374)),
  'LLRR.LLR': show(2, left(179, 390, 4)),
  'LLRR.LRL': show(2, left(34, 225), right(110, 270), left(184, 380, 2)),
  'LLRR.RX': show(2, right(48, 252, 2), both(193, 328, 2)),

  'LRRL.LL': show(1, left(22, 145), right(95, 208), left(170, 332)),
  'LRRL.RR': show(1, both(0, 130, 2), right(177, 355)),
  'LRRL.LLR': show(2, left(55, 200, 2), right(116, 288), right(188, 365)),
  'LRRL.LRL': show(2, both(40, 212, 2), left(126, 285), right(174, 374)),
  'LRRL.RX': show(2, right(90, 280), both(199, 330, 3)),

  'LLRLR.LL': show(2, left(48, 203), left(66, 249), left(176, 375, 2)),
  'LLRLR.RR': show(2, right(63, 234, 2), right(185, 385, 2)),
  'LLRLR.LLR': show(3, left(36, 212, 2), left(74, 245), right(201, 365, 2)),
  'LLRLR.LRL': show(3, left(51, 190), right(101, 277, 2), left(191, 375, 2)),
  'LLRLR.RX': show(3, right(34, 208), left(86, 247), both(207, 363, 3)),

  'LRLRL.LL': show(2, left(39, 189), right(103, 241), left(180, 384, 2)),
  'LRLRL.RR': show(2, right(29, 150), left(75, 260), right(190, 358, 2)),
  'LRLRL.LLR': show(3, left(47, 234, 2), right(120, 318), right(184, 401, 2)),
  'LRLRL.LRL': show(
    3,
    left(32, 142),
    right(66, 202),
    left(102, 264),
    right(143, 320),
    left(198, 398),
  ),
  'LRLRL.RX': show(3, right(82, 269, 2), both(211, 380, 3)),

  'LLRRX.LL': show(3, left(60, 252, 2), left(151, 333), left(190, 402, 2)),
  'LLRRX.RR': show(3, right(62, 241), right(119, 303, 2), right(204, 402, 2)),
  'LLRRX.LLR': show(4, left(52, 230, 2), left(111, 324, 2), right(205, 414, 2)),
  'LLRRX.LRL': show(4, left(67, 238, 2), right(156, 308, 2), left(215, 418, 2)),
  'LLRRX.RX': show(
    4,
    right(48, 240),
    right(70, 302),
    both(134, 344, 2),
    both(221, 415, 2),
  ),

  'LRLLX.LL': show(3, both(65, 188, 2), left(185, 380, 3)),
  'LRLLX.RR': show(3, both(44, 215, 2), right(134, 300), right(200, 402, 2)),
  'LRLLX.LLR': show(4, left(46, 203, 2), right(156, 314), right(210, 399, 3)),
  'LRLLX.LRL': show(4, left(52, 243), right(91, 310, 2), left(214, 412, 3)),
  'LRLLX.RX': show(4, right(63, 204, 2), left(139, 335, 2), both(239, 412, 2)),

  'LLXLL.LL': show(3, left(35, 179), left(92, 260, 2), left(186, 392, 2)),
  'LLXLL.RR': show(3, left(54, 215, 2), right(110, 287), right(195, 391, 2)),
  'LLXLL.LLR': show(4, left(66, 276, 3), right(196, 396, 3)),
  'LLXLL.LRL': show(4, left(34, 190), right(108, 304, 2), left(213, 404, 3)),
  'LLXLL.RX': show(4, right(103, 315, 2), both(236, 416, 4)),

  'LLXRR.LL': show(3, left(78, 262, 3), right(185, 373, 2)),
  'LLXRR.RR': show(3, right(48, 207, 2), right(142, 328, 2), right(207, 418)),
  'LLXRR.LLR': show(4, left(40, 241), left(91, 280, 2), right(212, 414, 3)),
  'LLXRR.LRL': show(
    4,
    left(35, 214),
    right(76, 271),
    left(114, 317),
    both(225, 398, 3),
  ),
  'LLXRR.RX': show(
    4,
    left(54, 248),
    left(70, 336),
    left(86, 420),
    right(159, 248),
    right(175, 336),
    right(191, 420),
  ),

  'LRXLL.LL': show(3, both(70, 245, 2), left(129, 332), left(190, 407, 2)),
  'LRXLL.RR': show(3, left(36, 166), right(90, 296), right(198, 395, 3)),
  'LRXLL.LLR': show(
    4,
    left(35, 192),
    left(103, 314, 2),
    right(155, 340),
    right(213, 412, 2),
  ),
  'LRXLL.LRL': show(4, left(49, 207, 2), right(132, 337, 3), left(209, 407)),
  'LRXLL.RX': show(5, both(251, 420, 'all')),

  'LRXRR.LL': show(3, left(62, 240, 2), right(142, 327, 2), left(203, 391)),
  'LRXRR.RR': show(3, right(104, 310, 3), right(210, 406, 2)),
  'LRXRR.LLR': show(4, left(50, 235, 2), right(98, 337, 2), both(201, 400, 2)),
  'LRXRR.LRL': show(4, both(66, 216, 2), left(151, 360, 3), right(233, 420)),
  'LRXRR.RX': show(5, both(263, 420, 'all')),
};

/** The exact impact score used by the simulation, presenter and practice stage. */
export function commandShow(code: FootCode): CommandShow {
  return SCORE[code];
}
