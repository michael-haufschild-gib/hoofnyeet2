import { BREAKFAST } from './breakfast';
import { BRUNCH } from './brunch';
import { HOLIDAY } from './holiday';
import { LUNCH } from './lunch';
import { PANTRY } from './pantry';
import { PASTRIES } from './pastries';

/** Candy's company and the three holidaymakers who sneak onto other menus. */
export const SWEETS = {
  ...PASTRIES,
  ...PANTRY,
  ...LUNCH,
  ...BREAKFAST,
  ...BRUNCH,
  ...HOLIDAY,
};
