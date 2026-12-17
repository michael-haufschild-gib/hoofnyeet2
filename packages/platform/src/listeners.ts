/**
 * Subscriber lists behind the ports' on(), onAction() and watch() calls.
 */

/**
 * Throws what listeners threw in one round, after all of them ran: nothing
 * for none, the error itself for one, an AggregateError for several.
 */
export function rethrowAll(errors: readonly unknown[] | null, what: string) {
  if (errors === null || errors.length === 0) return;
  if (errors.length === 1) throw errors[0];
  throw new AggregateError(errors, `${errors.length} ${what} threw`);
}

/** `errors` with `error` added, made on the first failure of a round. */
export function withError(errors: unknown[] | null, error: unknown) {
  const list = errors ?? [];
  list.push(error);
  return list;
}

/**
 * The listeners of one event whose arguments are `T`, called in the order
 * they subscribed. Ending a subscription takes effect at once, even during
 * a round, and the same function may subscribe twice. One that throws stops
 * none of the others, so a failing audio unlock never costs the tap its
 * action; its error is rethrown when the round ends.
 */
export class Listeners<T extends readonly unknown[]> {
  private list: readonly ((...args: T) => void)[] = [];
  private readonly what: string;

  /** Listeners named `what` in the error of a round where several threw. */
  constructor(what: string) {
    this.what = what;
  }

  /** How many subscriptions are live. */
  get size(): number {
    return this.list.length;
  }

  /** Subscribes `fn`; the returned function ends that subscription. */
  add(fn: (...args: T) => void): () => void {
    const entry = (...args: T): void => fn(...args);
    this.list = [...this.list, entry];
    return () => {
      this.list = this.list.filter((listener) => listener !== entry);
    };
  }

  /** Calls every live listener with `args`, then rethrows what they threw. */
  emit(...args: T): void {
    let errors: unknown[] | null = null;
    for (const listener of this.list) {
      if (!this.list.includes(listener)) continue;
      try {
        listener(...args);
      } catch (error) {
        errors = withError(errors, error);
      }
    }
    rethrowAll(errors, this.what);
  }
}
