import { demolitionStop } from '../../sim/types/demolition';

type Stage = typeof import('./stage').ScrapStage;
let stage: Stage | undefined;

/** Bring in the breakaway car and results display before the applicable crossing. */
export async function bookDemolition(stop: number) {
  if (demolitionStop(stop) && !stage)
    stage = (await import('./stage')).ScrapStage;
}

/** The first countdown draw must already have the whole bonus routine available. */
export function scrapVenue() {
  if (!stage) throw new Error('Unprepared demolition stage');
  return stage;
}
