type Attractions = typeof import('./attractions').ATTRACTIONS;

let cast: Attractions | undefined;

/** The windmill and clouds ship with Farm. Bring in the other mechanisms with their first painting. */
export async function bookScenery(level: number) {
  if (level !== 1 && !cast) cast = (await import('./attractions')).ATTRACTIONS;
}

/** The crossing waits for its actors. Drawing the sky must never start a download. */
export function sceneryCast(level: number) {
  if (level === 1) return null;
  if (!cast) throw new Error('Unprepared scenery for venue ' + level);
  return cast;
}
