import { SWEETS } from '../sweets/company';
import { RINGS } from '../rings/company';
import { GRIND } from '../grind/company';
import { GRAVITY } from '../gravity/company';
import { SPIRITS } from '../spirits/company';
import { TIDAL } from '../tidal/company';
import { CAVES } from '../caves/company';
import { GALA } from '../gala/company';
import { GUT } from '../gut/company';
import { CLOCK } from '../clock/company';
import { PORTERS } from '../porters/company';
import { FRIENDS } from '../friends/company';
import { JACK } from '../jack/company';
import { WAKE_PLAYERS } from '../wake/company';
import { PIPES } from '../pipes/company';
import { SOAPBOX } from '../soapbox/company';
/** The touring cast travels as one bill after the opening farm. */
export const ROAD_SHOW = {
  ...SWEETS,
  ...RINGS,
  ...GRIND,
  ...GRAVITY,
  ...SPIRITS,
  ...TIDAL,
  ...CAVES,
  ...GALA,
  ...GUT,
  ...CLOCK,
  ...PORTERS,
  ...FRIENDS,
  ...JACK,
  ...PIPES,
  ...SOAPBOX,
  ...WAKE_PLAYERS,
};
