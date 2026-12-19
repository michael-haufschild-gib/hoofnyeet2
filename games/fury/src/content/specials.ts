import type { SpecialId } from '../sim/types/special';

/** What's in the chamber, and the instant the move connects. */
export const SPECIALS: Readonly<
  Record<SpecialId, { name: string; cry: string }>
> = {
  quake: { name: 'ASSQUAKE', cry: '6.9 ON THE SHITTER SCALE' },
  dung: { name: 'DUNG FU', cry: 'BLACK EYE. BROWN BELT.' },
  copter: { name: 'MEAT COPTER', cry: 'THE WURST WAY TO DIE' },
  trojan: { name: 'TROJAN ARSE', cry: 'OH SHIT. THERE ARE MORE OF HER.' },
  napalm: { name: 'NEIGH-PALM', cry: 'THE DUCK HAS AIR SUPERIORITY' },
  bovine: { name: 'HOLY COW', cry: 'BAPTISM BY TIT' },
  runaway: { name: 'PAIN TRAIN', cry: 'MIND THE GAPING WOUND' },
  gavel: { name: 'GAVELANCHE', cry: 'GUILTY. GUILTY. PULP.' },
  cluck: { name: 'MOTHERCLUCKER', cry: 'FREE RANGE. NO SURVIVORS.' },
  orbital: {
    name: 'JEWISH SPACE LASER',
    cry: 'LEAH SAID NO. THE CHICKEN HIT IT.',
  },
};
