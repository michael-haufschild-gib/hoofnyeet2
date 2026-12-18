import { FOUND } from './found';
import { LOST } from './lost';
import { UNDERTAKERS } from './undertakers';
import { WOUND } from './wound';

/** The spring acts carry their own prizes to the front of the stage. */
export const JACK = { ...UNDERTAKERS, ...WOUND, ...LOST, ...FOUND };
