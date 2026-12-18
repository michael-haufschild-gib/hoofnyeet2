import { enlist } from '../../src/sim/combat/scripts';
import type { FuryState, Side } from '../../src/sim/types/types';

/** A plain charted sheep scheduled to reach the strike line at `at`. */
export function marchingSheep(s: FuryState, at: number, side: Side) {
  return enlist(s, {
    at,
    side,
    kind: 'grunt',
    actor: 'sheep',
    v: 200,
    hp: 1,
    flips: 0,
    ammo: 0,
    cloak: false,
    wait: false,
    size: 1,
    path: { type: 'march' },
    next: 0,
    owner: 0,
    crossed: false,
    count: 0,
  });
}
