/** After a second failure a shared module may stay rejected for the life of the page. */
export function reloadNeeded(error: unknown) {
  return error instanceof Error && error.name === 'ChunkLoadError';
}

/**
 * Both imports can depend on the same file. Settle their retry counters
 * together, so a late first rejection cannot overtake the next attempt.
 * Media requests are cancellable and deliberately stay outside this pair.
 */
export async function openingModules<A, B>(
  left: Promise<A>,
  right: Promise<B>,
): Promise<[A, B]> {
  const [a, b] = await Promise.allSettled([left, right]);
  if (b.status === 'rejected' && reloadNeeded(b.reason)) throw b.reason;
  if (a.status === 'rejected') throw a.reason;
  if (b.status === 'rejected') throw b.reason;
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
