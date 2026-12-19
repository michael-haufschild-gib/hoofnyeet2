/** Connected kicks needed to bank one two-lane attack. */
export const SPECIAL_COST = 5;

/** Receipts before the chicken joins the bill. */
export const CLUCK_AT = 89;
/** The twentieth stop is indexed from zero. */
export const ORBITAL_STOP = 19;
/** Ordinary performances between two orbital attacks. */
export const OLD_BILL = 9;

/** Button, ignition, full extension and recall on the same clock as the special's cast. */
export const FORECAST = { peck: 0.23, fire: 0.34, split: 0.53, hatch: 0.72 };

/** The acts in order of debut, also the order on the special key. */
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
