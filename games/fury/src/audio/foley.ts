import type { FootCode } from '../sim/types/footwork';
import type { FurySfx } from './sfx';

type Spot = { sound: FurySfx; rate: number; tick?: number; on?: 'hit' | 'ko' };
type Score = readonly Readonly<Spot>[];

// Props have their own noise. A body can only sound after the preceding strike connects.
const hit = (sound: FurySfx, rate = 1): Spot => ({ sound, rate });
const at = (tick: number, sound: FurySfx, rate = 1) => ({ tick, sound, rate });
const ko = (spot: Spot): Spot => ({ ...spot, on: 'ko' });
const contact = (spot: Spot): Spot => ({ ...spot, on: 'hit' });

/** One hit per strike, whatever the crowd size. These recordings are already resident on every route. */
export const FOOTWORK_FOLEY: Readonly<Record<FootCode, Score>> = {
  // Court of Hooves
  'LLRR.LL': [
    at(0, 'receipt-rip', 1.18),
    hit('stamp', 1.24),
    hit('court-clobber', 0.83),
    ko(at(187, 'tooth-plink', 1.48)),
  ],
  'LLRR.RR': [
    at(0, 'plush-swing', 1.07),
    hit('court-clobber', 1.35),
    hit('woodbreak', 1.12),
    at(96, 'drop-whistle', 1.3),
    hit('metalcrash', 1.24),
  ],
  'LLRR.LLR': [
    at(0, 'gumboot', 0.92),
    at(62, 'drop-whistle', 0.8),
    hit('fury-clincher', 0.74),
    ko(at(197, 'blood-bag', 0.86)),
  ],
  'LLRR.LRL': [
    at(0, 'barbershop', 1.32),
    hit('tissue-stretch', 1.2),
    hit('boing', 0.8),
    ko(hit('bone-pop', 0.83)),
  ],
  'LLRR.RX': [
    at(0, 'carpet', 1.26),
    hit('woodbreak', 1.3),
    at(132, 'fury-scrunch', 0.86),
    ko(hit('blood-bag', 0.82)),
  ],

  // Farm to table
  'LRRL.LL': [
    at(0, 'wringer', 0.82),
    ko(hit('blood-bag', 1.24)),
    contact(hit('tissue-stretch', 0.74)),
    contact(hit('splat', 0.82)),
  ],
  'LRRL.RR': [
    hit('woodbreak', 1.9),
    at(34, 'omelette', 1.08),
    hit('metalcrash', 1.38),
  ],
  'LRRL.LLR': [
    at(0, 'rib-xylophone', 1.64),
    hit('tooth-plink', 0.75),
    hit('water', 0.89),
    ko(hit('bone-pop', 0.88)),
  ],
  'LRRL.LRL': [
    at(0, 'gore-ignite', 0.96),
    hit('tissue-stretch', 0.81),
    hit('rebound', 0.91),
    hit('fury-clincher', 1.15),
    ko(at(207, 'tooth-plink', 1.42)),
  ],
  'LRRL.RX': [
    at(0, 'duck-pilot', 1.1),
    hit('water', 1.4),
    at(102, 'squish', 0.88),
    contact(hit('splat', 0.86)),
  ],

  // Private practice
  'LLRLR.LL': [
    at(0, 'plush-swing', 1.23),
    ko(hit('bone-pop', 0.8)),
    hit('tissue-stretch', 0.86),
    hit('woodbreak', 1.5),
    ko(at(202, 'ribs-rise', 1.16)),
  ],
  'LLRLR.RR': [
    at(0, 'skedaddle', 1.09),
    hit('coin', 1.12),
    ko(hit('blood-bag', 0.86)),
  ],
  'LLRLR.LLR': [
    at(0, 'equip', 0.85),
    hit('ring', 1.23),
    hit('cowchoir', 1.52),
    contact(hit('splat', 0.78)),
  ],
  'LLRLR.LRL': [
    at(0, 'bowel-solo', 1.48),
    hit('metalcrash', 1.5),
    hit('boing', 0.76),
    hit('woodbreak', 0.92),
  ],
  'LLRLR.RX': [
    at(0, 'gumboot', 0.95),
    contact(hit('splat', 0.7)),
    ko(hit('blood-bag', 1.1)),
    at(105, 'gallop', 1.55),
    hit('horse-in-a-horse', 1.44),
  ],

  // Sunday service
  'LRLRL.LL': [
    at(0, 'haunted-encore', 1.16),
    ko(hit('bone-pop', 1.2)),
    ko(hit('bone-pop', 1.02)),
    ko(hit('blood-bag', 0.81)),
  ],
  'LRLRL.RR': [
    at(0, 'barbershop', 1.23),
    hit('ring', 1.29),
    hit('cowchoir', 1.17),
    hit('tooth-plink', 1.18),
    ko(at(200, 'boneclatter', 1.28)),
  ],
  'LRLRL.LLR': [
    at(0, 'skedaddle', 1.19),
    hit('stamp', 0.73),
    hit('jump', 0.95),
    hit('water', 1.15),
  ],
  'LRLRL.LRL': [
    at(0, 'honk', 1.35),
    hit('equip', 1.09),
    hit('rebound', 1.13),
    hit('equip', 1.24),
    hit('rebound', 1.38),
    hit('gore-ignite', 0.85),
    at(205, 'soul-reject', 1.49),
  ],
  'LRLRL.RX': [
    at(0, 'shave', 1.36),
    hit('tissue-stretch', 0.81),
    at(148, 'carpet', 1.14),
    hit('woodbreak', 1.35),
    at(224, 'jump', 1.17),
  ],

  // Circus casualties
  'LLRRX.LL': [
    at(0, 'honk', 1.11),
    hit('boing', 0.84),
    ko(at(82, 'wobble', 1.31)),
    ko(hit('bone-pop', 1.28)),
    contact(hit('splat', 0.92)),
  ],
  'LLRRX.RR': [
    at(0, 'laugh', 1.65),
    hit('tissue-stretch', 0.84),
    hit('boing', 1.33),
    at(148, 'honk', 1.44),
    ko(hit('blood-bag', 1.14)),
  ],
  'LLRRX.LLR': [
    at(0, 'drop-whistle', 1.7),
    hit('stamp', 0.69),
    hit('tissue-stretch', 0.66),
    at(134, 'carpet', 1.02),
    contact(hit('splat', 0.84)),
  ],
  'LLRRX.LRL': [
    at(0, 'meat-spin', 1.37),
    hit('rebound', 1.24),
    at(122, 'plush-swing', 1.5),
    hit('equip', 1.43),
    hit('metalcrash', 1.51),
  ],
  'LLRRX.RX': [
    at(0, 'equip', 0.85),
    hit('fury-clincher', 0.89),
    hit('fury-clincher', 1.08),
    at(101, 'drop-whistle', 0.91),
    hit('boing', 0.87),
    contact(hit('splat', 0.77)),
  ],

  // Porcelain thunder
  'LRLLX.LL': [
    at(0, 'vacuum-pack', 0.88),
    ko(hit('bone-pop', 0.76)),
    ko(at(92, 'sheep', 1.49)),
    ko(hit('blood-bag', 0.84)),
  ],
  'LRLLX.RR': [
    at(0, 'court-flush', 1.08),
    hit('court-clobber', 1.18),
    at(90, 'teethchomp', 1.43),
    hit('court-clobber', 0.91),
    hit('metalcrash', 1.38),
  ],
  'LRLLX.LLR': [
    at(0, 'dairy-press', 1.15),
    hit('water', 1.19),
    hit('water', 0.91),
    hit('woodbreak', 1.33),
    ko(at(216, 'boneclatter', 1.18)),
  ],
  'LRLLX.LRL': [
    at(0, 'fowl-rage', 1.43),
    contact(hit('splat', 1.57)),
    hit('jump', 0.9),
    at(114, 'drop-whistle', 0.84),
    hit('metalcrash', 1.13),
  ],
  'LRLLX.RX': [
    at(0, 'locomotive', 1.36),
    hit('court-clobber', 0.73),
    hit('gore-ignite', 0.72),
    at(151, 'chilli-bombs', 1.02),
    contact(hit('splat', 0.71)),
    at(253, 'bowel-solo', 1.41),
  ],

  // Tomorrow got fired
  'LLXLL.LL': [
    at(0, 'baler', 1.23),
    hit('stamp', 1.11),
    contact(hit('tissue-stretch', 1.47)),
    hit('woodbreak', 0.91),
  ],
  'LLXLL.RR': [
    at(0, 'receipt-rip', 1.02),
    hit('equip', 1.31),
    hit('stamp', 0.97),
    ko(hit('bone-pop', 0.75)),
  ],
  'LLXLL.LLR': [
    at(0, 'drop-whistle', 1.36),
    hit('metalcrash', 1.22),
    at(114, 'chilli-bombs', 1.03),
    hit('explosion', 1.65),
  ],
  'LLXLL.LRL': [
    at(0, 'high-note', 1.25),
    contact(hit('splat', 1.28)),
    at(86, 'plush-swing', 0.98),
    contact(hit('splat', 0.94)),
    at(183, 'plush-swing', 0.87),
    contact(hit('fury-clincher', 0.79)),
  ],
  'LLXLL.RX': [
    at(0, 'equip', 1.35),
    at(42, 'coin', 1.36),
    hit('stamp', 0.92),
    at(147, 'cowchoir', 1.13),
    hit('ring', 1.23),
  ],

  // Straight to VHS
  'LLXRR.LL': [
    at(0, 'receipt-rip', 1.51),
    hit('stamp', 0.73),
    at(123, 'tissue-stretch', 0.74),
    hit('fury-clincher', 0.72),
  ],
  'LLXRR.RR': [
    at(0, 'metalcrash', 1.38),
    hit('explosion', 1.37),
    hit('gore-ignite', 0.72),
    hit('explosion', 1.66),
    at(218, 'coin', 1.38),
  ],
  'LLXRR.LLR': [
    at(0, 'equip', 1.18),
    hit('court-clobber', 1.36),
    hit('court-clobber'),
    at(162, 'plush-swing', 0.81),
    hit('court-clobber', 0.76),
    ko(at(224, 'blood-bag', 1.15)),
  ],
  'LLXRR.LRL': [
    at(0, 'baler', 1.09),
    hit('equip', 1.31),
    hit('woodbreak', 1.41),
    contact(hit('tissue-stretch', 0.97)),
    at(142, 'sheep', 1.55),
    contact(hit('splat', 0.81)),
  ],
  'LLXRR.RX': [
    at(0, 'equip', 0.91),
    hit('fury-clincher', 0.91),
    hit('fury-clincher', 1.05),
    hit('fury-clincher', 0.84),
    at(117, 'tissue-stretch', 0.76),
    hit('fury-clincher', 1.11),
    hit('fury-clincher', 0.98),
    hit('fury-clincher', 0.69),
  ],

  // Dinner in hell
  'LRXLL.LL': [
    at(0, 'fowl-rage', 1.59),
    hit('woodbreak', 1.8),
    hit('rebound', 1.43),
    ko(hit('blood-bag', 0.87)),
  ],
  'LRXLL.RR': [
    at(0, 'bowel-solo', 1.28),
    hit('gore-ignite', 1.16),
    hit('jump', 0.77),
    at(105, 'drop-whistle', 0.91),
    contact(hit('splat', 0.73)),
  ],
  'LRXLL.LLR': [
    at(0, 'meat-spin', 1.18),
    hit('equip', 0.93),
    hit('gore-ignite', 1.21),
    ko(hit('blood-bag', 1.11)),
    hit('metalcrash', 1.38),
  ],
  'LRXLL.LRL': [
    at(0, 'baler', 1.47),
    hit('woodbreak', 0.68),
    hit('court-clobber', 0.73),
    at(169, 'teethchomp', 1.13),
    ko(hit('blood-bag', 0.81)),
    at(220, 'bowel-solo', 1.41),
  ],
  'LRXLL.RX': [
    at(0, 'haunted-encore', 1.12),
    at(96, 'gore-ignite', 0.76),
    at(154, 'chilli-bombs', 0.99),
    hit('explosion', 1.68),
    at(263, 'soul-reject', 1.61),
  ],

  // End of everything
  'LRXRR.LL': [
    at(0, 'drop-whistle', 1.37),
    hit('court-clobber', 0.77),
    hit('court-clobber', 1.34),
    ko(hit('bone-pop', 0.72)),
    ko(at(215, 'boneclatter', 1.37)),
  ],
  'LRXRR.RR': [
    at(0, 'wobble', 1.21),
    hit('tooth-plink', 0.92),
    at(147, 'vacuum-pack', 0.63),
    ko(hit('blood-bag', 0.78)),
  ],
  'LRXRR.LLR': [
    at(0, 'chilli-bombs', 1.48),
    hit('gore-ignite', 0.84),
    hit('fury-clincher', 0.67),
    at(118, 'bowel-solo', 0.82),
    hit('explosion', 1.74),
  ],
  'LRXRR.LRL': [
    at(0, 'fury-scrunch', 0.84),
    hit('woodbreak', 0.92),
    at(93, 'omelette', 0.73),
    hit('fowl-rage', 1.12),
    hit('court-clobber', 0.64),
    ko(at(243, 'blood-bag', 1.05)),
  ],
  'LRXRR.RX': [
    at(0, 'receipt-rip', 1.22),
    at(115, 'vacuum-pack', 0.78),
    at(178, 'fury-rush', 0.86),
    hit('fury-clincher', 0.72),
    at(273, 'ring', 1.43),
  ],
};
