/**
 * Runs every callback of a batch even when some throw, then rethrows: the
 * one error as it is, several as an AggregateError. Scope disposal and
 * Signal notification use it so one failing listener or disposer cannot
 * leak the rest.
 */
export function settleAll<T>(
  items: readonly T[],
  run: (item: T) => void,
  what: string,
): void {
  const errors: unknown[] = [];
  for (const item of items) {
    try {
      run(item);
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length === 1) throw errors[0];
  if (errors.length > 1)
    throw new AggregateError(
      errors,
      `[AGENT FIX]: ${errors.length} ${what} threw; each error is in .errors. Fix every one: the others still ran.`,
    );
}
