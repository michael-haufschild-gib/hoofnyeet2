/** Connected kicks needed to bank one two-lane attack. */
export const SPECIAL_COST = 5;

/** The attack on the middle pad, independent of the automatic weapon. */
export type SpecialId = 'quake' | 'dung' | 'copter';

/** A swing can reach an attacker on either side, but only once, even on the way back. */
export interface SpecialAttack {
  readonly id: SpecialId;
  readonly startTick: number;
  /** Redeem on contact, counting fresh kicks from the instant the button was pressed. */
  readonly atHit: number;
  readonly caught: number[];
}
