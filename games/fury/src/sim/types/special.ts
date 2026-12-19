/** Connected kicks needed to bank one two-lane attack. */
export const SPECIAL_COST = 10;

/** At 120 ticks per second a paid attack rests for 33 combat seconds before PERFECT rebates. */
export const SPECIAL_COOLDOWN_TICKS = 3960;

/** A pair of landed kicks fills one of the five slots in the grin. */
export const SPECIAL_TEETH = SPECIAL_COST / 2;

/** Chicken debut on the original bills, needed to recover pre-draw saves. */
export const CLUCK_AT = 89;
/** The twentieth stop is indexed from zero. */
export const ORBITAL_STOP = 19;
/** Ordinary performances between two orbital attacks. */
export const OLD_BILL = 9;

/** Button, ignition, full extension and recall on the same clock as the special's cast. */
export const FORECAST = { press: 0.23, fire: 0.34, split: 0.53, hatch: 0.72 };

/** The seven special moves with their own casts. */
export const ENCORES = [
  'trojan',
  'napalm',
  'bovine',
  'runaway',
  'gavel',
  'cluck',
  'orbital',
] as const;

/** An act recruited after the opening rotation. */
export type EncoreId = (typeof ENCORES)[number];

/** The attack on the middle pad, independent of the automatic weapon. */
export type SpecialId = 'quake' | 'dung' | 'copter' | EncoreId;

/** Ordinary receipts required before each debut. The laser follows the level instead. */
export const SPECIAL_DEBUT = [0, 0, 0, 3, 5, 8, 12, 17, 23] as const;

/** The pool grows on first performances. The last place is reserved for the satellite. */
export const SPECIAL_POOL: readonly SpecialId[] = [
  'quake',
  'dung',
  'copter',
  ...ENCORES,
];

/** The laser on level twenty leaves the next regular debut in place. */
export function regularSpecials(uses: number) {
  let count = 3;
  while (count < SPECIAL_DEBUT.length && (SPECIAL_DEBUT[count] ?? 0) <= uses)
    count++;
  return count;
}

/** The first three acts travel with the pony. Each later act brings a cast of its own. */
export function isEncore(id: SpecialId): id is EncoreId {
  return id !== 'quake' && id !== 'dung' && id !== 'copter';
}

/** A swing can reach an attacker on either side, but only once, even on the way back. */
export interface SpecialAttack {
  readonly id: SpecialId;
  readonly startTick: number;
  /** Redeem on contact, counting fresh kicks from the instant the button was pressed. */
  readonly atHit: number;
  readonly caught: number[];
  /** A side stays spent after its body has left the stage. */
  drove?: 'left' | 'right' | 'both';
}
