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
