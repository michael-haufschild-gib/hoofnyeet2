import { CHASM } from './chasm';
import { CRETACEOUS } from './cretaceous';
import { DEVILLED } from './devilled';
import { LOIN } from './loin';
import { OSTRICH } from './ostrich';

/** Jurassic company and its visitors from the theatre. */
export const CAVES = {
  ...LOIN,
  ...OSTRICH,
  ...CHASM,
  ...DEVILLED,
  ...CRETACEOUS,
};
