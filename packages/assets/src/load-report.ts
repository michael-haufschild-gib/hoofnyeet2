import type { FailReason, ImageMode, LoadPriority } from './fetch-entry.ts';

/** Who a load is for and what may stop it. */
export interface LoadOptions {
  /** The holder of what loads (a scope, a level); release(owner) frees it. */
  readonly owner: object;
  /** A higher priority takes the next slot ahead of queued work. Defaults to 'normal'. */
  readonly priority?: LoadPriority;
  /** 'encoded' reserves bytes. Default 'bitmap' accepts a previously uploaded image.
   * Use 'open' to create a new texture after another display closed its bitmap. */
  readonly images?: ImageMode | 'open';
  /** Aborting it ends the load at once and cancels requests no other load waits for. */
  readonly signal: AbortSignal;
  /**
   * Called as each entry settles: `settled` of `of` entries, failures
   * counted. Each call runs in a microtask of its own, as an event listener
   * does: a throw from it is reported as uncaught and the load goes on.
   */
  readonly progress?: (settled: number, of: number) => void;
}

/**
 * Hands `settled` of `of` to `progress` in a microtask of its own, so a
 * throw from it is reported as uncaught, never a rejection of load().
 */
export function reportLoadProgress(
  progress: LoadOptions['progress'],
  settled: number,
  of: number,
): void {
  if (progress !== undefined) queueMicrotask(() => progress(settled, of));
}

/** One entry of a group that did not load, after every attempt. */
export interface LoadFailure<Id extends string = string> {
  readonly id: Id;
  /** The URL requested: the entry's public path at its build version. */
  readonly url: string;
  readonly reason: FailReason;
  /** The HTTP status of the last attempt; 0 when no response came. */
  readonly status: number;
  /** Attempts made: 1 + LOAD_POLICY.retries for a failure. */
  readonly attempts: number;
  /** The last attempt's error, for logs; not worded for players. */
  readonly message: string;
}

/**
 * How a load went: 'loaded' (the owner holds every entry of the group),
 * 'failed' (some entries failed; the rest are held), 'aborted' (stopped by
 * a signal, release() or a lost consumer, earlier entries still held) or
 * 'unknown-group' (the catalog has no such group).
 */
export type LoadOutcome = 'loaded' | 'failed' | 'aborted' | 'unknown-group';

/** What one load() came to. It never rejects: failures are values here. */
export interface LoadReport<
  Id extends string = string,
  Group extends string = string,
> {
  readonly group: Group;
  readonly outcome: LoadOutcome;
  /** The group's entries the owner holds now, in group order. */
  readonly loaded: readonly Id[];
  readonly failed: readonly LoadFailure<Id>[];
  /** The group's entries the abort left unloaded, in group order. */
  readonly aborted: readonly Id[];
}

/** How one entry ended for one load; report() puts the id on a failure. */
export type Settle =
  | { readonly kind: 'held' }
  | { readonly kind: 'failed'; readonly failure: Omit<LoadFailure, 'id'> }
  | { readonly kind: 'aborted' };

/** 'aborted' when any entry was cut short, else 'failed' when any failed, else 'loaded'. */
export function outcomeOf(outcomes: readonly Settle[]): LoadOutcome {
  if (outcomes.some((outcome) => outcome.kind === 'aborted')) return 'aborted';
  if (outcomes.some((outcome) => outcome.kind === 'failed')) return 'failed';
  return 'loaded';
}

/** The report of a load of `ids` that ended in `outcomes`, one per id. */
export function report<Id extends string, Group extends string>(
  group: Group,
  outcome: LoadOutcome,
  ids: readonly Id[],
  outcomes: readonly Settle[],
): LoadReport<Id, Group> {
  const kindOf = (index: number) => outcomes[index]?.kind;
  return Object.freeze({
    group,
    outcome,
    loaded: ids.filter((_, index) => kindOf(index) === 'held'),
    failed: ids.flatMap((id, index) => {
      const settle = outcomes[index];
      return settle?.kind === 'failed' ? [{ id, ...settle.failure }] : [];
    }),
    aborted: ids.filter((_, index) => kindOf(index) === 'aborted'),
  });
}
