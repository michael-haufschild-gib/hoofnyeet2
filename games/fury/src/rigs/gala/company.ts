import { BELTERS } from './belters';
import { BRAVO } from './bravo';
import { CATERING } from './catering';
import { CONCERTO } from './concerto';
import { DOME } from './dome';
import { EGGED } from './egged';
import { ENCORE } from './encore';

/** Feast, Opera and the tourists who stowed away with the catering. */
export const GALA = {
  ...EGGED,
  ...DOME,
  ...CATERING,
  ...CONCERTO,
  ...ENCORE,
  ...BRAVO,
  ...BELTERS,
};
