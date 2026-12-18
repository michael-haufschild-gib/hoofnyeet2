import { CINDERS } from './cinders';
import { DEBT } from './debt';
import { GERIATRIC } from './geriatric';
import { STUFFING } from './stuffing';

/** The six pairs sharing a rope on the return tour. */
export const FRIENDS = {
  ...DEBT,
  ...CINDERS,
  ...STUFFING,
  ...GERIATRIC,
};
