import { REALMS, type RealmId } from '../content/realms';
import type { Rank } from '../types/types';

/** The keepsake each world hands over when its level is cleared. */
export const SOUVENIRS: Record<RealmId, string> = {
  farm: 'butter',
  candy: 'pudding',
  carnival: 'rose',
  office: 'stopper',
  moon: 'cog',
  afterlife: 'pill',
  reef: 'pearl',
  feast: 'truffle',
  jurassic: 'fossil',
  opera: 'bell',
  gut: 'germ',
  clock: 'alarm',
  hearse: 'uncle',
  chapel: 'forever',
  pier: 'death-token',
  morgue: 'toe-tag',
  nebula: 'event-shell',
  flume: 'rubber-ducky',
  cistern: 'golden-flush',
  diner: 'last-supper',
  ashes: 'wishbone',
  aviary: 'swan-song',
  crypt: 'jewels',
  noon: 'eclipse',
};

/** Every souvenir picture, for the things that throw them about. */
export const SOUVENIR_ART = Object.values(SOUVENIRS).map(
  (name) => '/arcade/cards/' + name + '.webp',
);

/** The rap-sheet entry that records a world's souvenir. */
export function stampId(realm: RealmId) {
  return `stamp:${realm}` as const;
}

/** Key of one souvenir on the rap sheet. */
export type StampId = ReturnType<typeof stampId>;

const GRADES: readonly Rank[] = ['C', 'B', 'A', 'S'];

/** The rap-sheet entry that records a rank earned in a world. */
export function gradeId(realm: RealmId, rank: Rank) {
  return `grade:${realm}:${rank}` as const;
}

/** Key of one rank earned in one world. */
export type GradeId = ReturnType<typeof gradeId>;

/** The best rank on record for a world, if it has ever been cleared. */
export function bestGrade(ids: readonly string[], realm: RealmId) {
  const held = GRADES.filter((rank) => ids.includes(gradeId(realm, rank)));
  return held.at(-1) ?? null;
}

/** Worlds whose souvenirs appear in a list of rap-sheet ids, in tour order. */
export function souvenirsIn(ids: readonly string[]): RealmId[] {
  return REALMS.map((realm) => realm.id).filter((id) =>
    ids.includes(stampId(id)),
  );
}
