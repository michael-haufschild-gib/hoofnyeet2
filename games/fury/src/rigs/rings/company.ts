import { BIG_TOP } from './big-top';
import { BRASS_BAND } from './brass';
import { EARFUL } from './earful';
import { PEANUTS } from './peanuts';
import { RINGSIDE } from './ringside';
import { SLEIGHT } from './ta-da';

/** Three rings of riffraff, including the out-of-towners in the audience. */
export const RINGS = {
  ...BIG_TOP,
  ...RINGSIDE,
  ...EARFUL,
  ...BRASS_BAND,
  ...SLEIGHT,
  ...PEANUTS,
};
