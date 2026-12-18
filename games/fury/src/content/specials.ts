import type { SpecialId } from '../sim/types/special';

/** What's in the chamber, and the instant the move connects. */
export const SPECIALS: Readonly<
  Record<SpecialId, { name: string; cry: string }>
> = {
  quake: { name: 'ASSQUAKE', cry: 'FAULT LINE IN MY CRACK' },
  dung: { name: 'DUNG FU', cry: 'RETURN TO SENDER' },
  copter: { name: 'MEAT COPTER', cry: 'GET TO THE CHOPPER' },
};
