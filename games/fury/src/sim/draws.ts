import { random, stream } from '../../../../packages/core/src/index';

/**
 * What a run's draws decide, one stream each (design §4): a wave's twist and
 * composition (keyed by level), the side a boss lands on and the perks on
 * offer (by stop, and rerolls bought), the order of mutators and of visions
 * (by seed alone), a boss's escort and the gadget frogs (by stop and the steps
 * since the level's intro).
 */
export type DrawLabel =
  | 'fury:twist'
  | 'fury:wave'
  | 'fury:boss-side'
  | 'fury:offer'
  | 'fury:mutators'
  | 'fury:visions'
  | 'fury:escort'
  | 'fury:frogs';

/**
 * Numbers in [0, 1) for one decision of the run seeded `seed`, from the
 * @kiln/core#stream keyed by `label` and the integer `keys`. Derived where
 * the decision is made and never stored, so a run resumed at a level draws
 * what the continuous run drew there.
 */
export function draws(seed: number, label: DrawLabel, ...keys: number[]) {
  return random(stream(seed, label, ...keys).s);
}
