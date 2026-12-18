import { BEREAVED } from './bereaved';
import { CATERING } from './cateringstaff';
import { FREIGHT } from './freight';
import { HANDOFF } from './handoff';

/** Bearers and their six very much alive deliveries. */
export const PORTERS = {
  ...BEREAVED,
  ...HANDOFF,
  ...CATERING,
  ...FREIGHT,
};
