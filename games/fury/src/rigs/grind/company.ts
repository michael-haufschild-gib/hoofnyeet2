import { AUDIT } from './audit';
import { INJUNCTION } from './injunction';
import { JAMMED } from './jammed';
import { OUTPATIENT } from './outpatient';
import { OVERHEAD } from './overhead';
import { SCISSORS } from './scissors';

/** Office workers, the suits upstairs and the odd lunch thief. */
export const GRIND = {
  ...INJUNCTION,
  ...SCISSORS,
  ...JAMMED,
  ...OUTPATIENT,
  ...OVERHEAD,
  ...AUDIT,
};
