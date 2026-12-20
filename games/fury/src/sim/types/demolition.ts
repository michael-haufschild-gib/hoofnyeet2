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

/** The next checkpoint is already safe. Only this live crossing owns the timed attempt. */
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
