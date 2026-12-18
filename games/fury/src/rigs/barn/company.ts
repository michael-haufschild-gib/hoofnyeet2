import { COACH } from './coach';
import { HALVES } from './halves';
import { HOTSEAT } from './hotseat';
import { NIGHTSHIFT } from './nightshift';
import { NUTS } from './nuts';
import { PADDOCK } from './paddock';
import { PARADE } from './parade';
import { WINGNUTS } from './wingnuts';

/** The farm ensemble, its visitors and the rescue crew. */
export const BARN = {
  ...PADDOCK,
  ...WINGNUTS,
  ...HALVES,
  ...NUTS,
  ...PARADE,
  ...HOTSEAT,
  ...COACH,
  ...NIGHTSHIFT,
};
