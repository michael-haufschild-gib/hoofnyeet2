import type { SpecialId } from '../sim/types/special';

/** What's in the chamber, and the instant the move connects. */
export const SPECIALS: Readonly<
  Record<SpecialId, { name: string; cry: string }>
> = {
  quake: { name: 'ASSQUAKE', cry: '6.9 ON THE SHITTER SCALE' },
  dung: { name: 'DUNG FU', cry: 'BLACK EYE. BROWN BELT.' },
  copter: { name: 'MEAT COPTER', cry: 'THE WURST WAY TO DIE' },
};
