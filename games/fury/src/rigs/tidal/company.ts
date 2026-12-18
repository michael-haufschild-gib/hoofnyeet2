import { BATHERS } from './bathers';
import { BATHROOM } from './bathroom';
import { LADS } from './lads';
import { SOAK } from './soak';
import { SUDS } from './suds';

/** Reef regulars, a professional card sharp and the visiting bathroom royalty. */
export const TIDAL = {
  ...SOAK,
  ...SUDS,
  ...LADS,
  ...BATHROOM,
  ...BATHERS,
};
