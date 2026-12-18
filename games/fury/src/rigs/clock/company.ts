import { APPLIANCES } from './appliances';
import { CRANKY } from './cranky';
import { REMINDER } from './reminder';
import { RINSE } from './rinse';
import { SCHOOL } from './school';

/** Early risers, their deranged doctor and the contents of the utility room. */
export const CLOCK = {
  ...CRANKY,
  ...SCHOOL,
  ...APPLIANCES,
  ...RINSE,
  ...REMINDER,
};
