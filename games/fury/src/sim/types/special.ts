import type { CommandRest, FootCode, FootMark } from './footwork';

/** Slots on the pad and in the controls poster. */
export const SPECIAL_TEETH = 5;

/** Zero-based tour stops. One more kick per tooth each decade until level 50. */
export function specialCost(stop: number) {
  if (stop >= 199) return 50;
  if (stop >= 99) return 40;
  return 5 * Math.min(6, 1 + Math.floor((stop + 1) / 10));
}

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
  readonly footwork?: FootMark;
  /** A signature already struck or saved a heart, independently of the ordinary charge. */
  performed?: true;
  /** Redeem on contact, counting fresh kicks from the instant the button was pressed. */
  readonly atHit: number;
  readonly caught: number[];
  /** A side stays spent after its body has left the stage. */
  drove?: 'left' | 'right' | 'both';
}

/** A physical S owns only the opportunity that was available on its down edge. */
export type SoloPress = { untilTick: number; sealed?: true } & (
  | { kind: 'gold'; atHit: number }
  | { kind: 'command'; atHit: number; mark: FootMark }
  | { kind: 'switch'; mark: FootMark }
  | { kind: 'miss' }
);

/** Active sweep, trailing protection and its single outstanding charge. */
export interface SpecialBank {
  /** In launch order. Each command has one recovery shared by either chord order. */
  resting?: CommandRest[];
  /** Only this stop's six highest-paying performances contribute to the bonus. */
  scored?: FootCode[];
  /** Most recent live move, also responsible for turning incoming hits aside. */
  special?: SpecialAttack;
  /** Earlier POWER moves finish in launch order, at most one per page on cooldown. */
  backing?: SpecialAttack[];
  /** The latest earned expiry wins. Overlapping commands never add durations together. */
  protectedUntil?: number;
  /** A missed ordinary sweep may end before the POWER already in flight. */
  reserved?: { readonly atHit: number; readonly untilTick: number };
  solo?: SoloPress;
  /** A final second of cover carries the original receipt even after an empty swing. */
  guard?: Pick<SpecialAttack, 'atHit' | 'footwork' | 'performed'> & {
    readonly untilTick: number;
  };
  /** The reserved kicks return on a payable approach. A retreat closes that offer until the next. */
  refund?: 'banked' | 'offered';
}

/** A command can launch dry. Its first contact or actual save earns the receipt. */
export type SpecialCue =
  | { type: 'special'; id: SpecialId; stage: 'ready' }
  | { type: 'special'; id: SpecialId; stage: 'fire'; footwork?: FootMark }
  | ({ type: 'footwork'; points: number } & FootMark)
  | ({ type: 'switchTricks' } & FootMark);
