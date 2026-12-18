import { ABDUCTION } from './abduction';
import { CHEESUS } from './cheesus';
import { MOONCOW } from './mooncow';
import { ORBIT } from './orbit';
import { PROBE } from './probe';
import { TENDER } from './tender';

/** Moon residents, two itinerant throwers and the holidaymakers heading home. */
export const GRAVITY = {
  ...PROBE,
  ...MOONCOW,
  ...CHEESUS,
  ...TENDER,
  ...ABDUCTION,
  ...ORBIT,
};
