import type { FuryEvent } from '../../src/sim/types/types';

/** Every FuryEvent type as a key; tsc rejects the table when the union gains or loses one. */
const EVENT_TYPE_TABLE: Readonly<Record<FuryEvent['type'], true>> = {
  spawn: true,
  kick: true,
  hit: true,
  bowled: true,
  kill: true,
  scatter: true,
  stage: true,
  flip: true,
  blast: true,
  hurt: true,
  block: true,
  bonk: true,
  clang: true,
  vip: true,
  coins: true,
  jackpot: true,
  heal: true,
  rampage: true,
  rampart: true,
  armed: true,
  special: true,
  footwork: true,
  switchTricks: true,
  detonation: true,
  super: true,
  gadget: true,
  trick: true,
  rank: true,
  combo: true,
  broken: true,
  shot: true,
  windup: true,
  'demolition-timeout': true,
  phase: true,
  perk: true,
  reroll: true,
  proc: true,
  revive: true,
  beans: true,
  bees: true,
  piano: true,
  launch: true,
  music: true,
  wave: true,
  dead: true,
};

function isFuryEventType(key: string): key is FuryEvent['type'] {
  return key in EVENT_TYPE_TABLE;
}

/** Every FuryEvent type, once each, in the order the union declares them. */
export const FURY_EVENT_TYPES: readonly FuryEvent['type'][] =
  Object.keys(EVENT_TYPE_TABLE).filter(isFuryEventType);
