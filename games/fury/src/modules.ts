/** After a second failure a shared module may stay rejected for the life of the page. */
export function reloadNeeded(error: unknown) {
  return error instanceof Error && error.name === 'ChunkLoadError';
}

/**
 * Several imports can depend on the same file. Settle their retry counters
 * together, so a late first rejection cannot overtake the next attempt.
 * Cancellable media loads stay outside this group.
 */
export async function openingModules<A, B>(
  left: Promise<A>,
  right: Promise<B>,
  ...other: readonly (Promise<unknown> | undefined)[]
): Promise<[A, B]> {
  const results = await Promise.allSettled([left, right, ...other]);
  const failures = results.filter((result) => result.status === 'rejected');
  const stuck = failures.find((result) => reloadNeeded(result.reason));
  if (stuck) throw stuck.reason;
  const [a, b, ...rest] = results;
  if (a.status === 'rejected') throw a.reason;
  if (b.status === 'rejected') throw b.reason;
  for (const task of rest) if (task.status === 'rejected') throw task.reason;
  return [a.value, b.value];
}

type Rehearsal = typeof import('./practice');
let booking: Promise<Rehearsal> | undefined;

/** A title drill and level preparation share one download. An open arena borrows it without fetching. */
export function bookPractice(source: 'load' | 'resident') {
  if (booking) return booking;
  if (source === 'resident')
    return Promise.reject(new Error('Practice was not prepared'));
  booking = import('./practice').catch((error: unknown) => {
    booking = undefined;
    throw error;
  });
  return booking;
}
