import { ACID } from './acid';
import { BUZZED } from './buzzed';
import { CHEW } from './chew';
import { FANGS } from './fangs';
import { LININGS } from './linings';
import { SEASICK } from './seasick';

/** Buttercup's trip through the digestive tract, from tooth to toilet. */
export const GUT = {
  ...ACID,
  ...SEASICK,
  ...LININGS,
  ...FANGS,
  ...BUZZED,
  ...CHEW,
};
