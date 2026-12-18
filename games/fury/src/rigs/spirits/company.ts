import { BOUDOIR } from './boudoir';
import { CORTEGE } from './cortege';
import { DISCO } from './disco';
import { SERMON } from './sermon';
import { UNDERTOW } from './undertow';
import { VOWS } from './vows';

/** The dearly departed, their wedding band, a VIP and two stray rounds. */
export const SPIRITS = {
  ...CORTEGE,
  ...DISCO,
  ...SERMON,
  ...VOWS,
  ...UNDERTOW,
  ...BOUDOIR,
};
