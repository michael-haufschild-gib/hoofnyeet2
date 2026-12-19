import type { RoadPrint } from './ink';
import { funeralTracks } from './funeral';
import { processionTracks } from './procession';
import { burialTracks } from './burial';
import { layingTracks } from './laying';
import { hatcheryTracks } from './hatchery';
import { motherTracks } from './mother';

/** Venue.level stays tied to the painting even on daily routes and in overtime. */
export const tourPrints: Partial<Record<number, RoadPrint>> = {
  ...funeralTracks,
  ...processionTracks,
  ...burialTracks,
  ...layingTracks,
  ...hatcheryTracks,
  ...motherTracks,
};
