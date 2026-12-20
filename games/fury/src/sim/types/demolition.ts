/** The next stop owns the prop earned on the crossing. */
export function demolitionStop(stop: number) {
  return stop > 0 && stop % 15 === 0;
}

/** Damageable props in the order they make their first appearance. */
export const DEMOLITION_TARGETS = [
  'trabant',
  'challenger',
  'orphanage',
  'box',
  'binder',
  'moon',
  'planet',
  'cabinet',
] as const;

/** One shared target between the two hooves. */
export type DemolitionTarget = (typeof DEMOLITION_TARGETS)[number];

/** The next checkpoint owns the target. Only the current attempt owns its damage. */
export interface Demolition {
  readonly target: DemolitionTarget;
  readonly lap: number;
  ticks: number;
  damage: number;
  /** A broken panel sends Buttercup over the prop. Measured from the first playable tick. */
  jumpedAt?: number;
}

/** The shoe's position and any damage it actually dealt to a shared prop. */
export interface KickSite {
  d: number;
  y: number;
  /** Damage after this hoof, before the other one can land on the same tick. */
  demolition?: { damage: number; reaction: 'dent' | 'break' | 'finish' };
}
