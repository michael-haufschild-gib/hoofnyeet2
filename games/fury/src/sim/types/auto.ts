/** A lane-clearing weapon the power meter arms. */
export type SuperId =
  | 'chipper'
  | 'vortex'
  | 'sun'
  | 'nuke'
  | 'boot'
  | 'jaws'
  | 'piano'
  | 'ufo'
  | 'laser';

/** The armoury, in the order worlds unlock it. */
export const SUPERS: readonly { id: SuperId; name: string; cry: string }[] = [
  { id: 'chipper', name: 'WOODCHIPPER', cry: 'FEED THE MACHINE' },
  { id: 'vortex', name: 'BLACK HOLE', cry: 'SPAGHETTI TIME' },
  { id: 'sun', name: 'THE SUN', cry: 'FACTOR ZERO' },
  { id: 'nuke', name: 'NUCLEAR OPTION', cry: 'BOTH SIDES. ALL OF IT.' },
  { id: 'boot', name: 'THE BOOT', cry: 'SIZE NINE HUNDRED' },
  { id: 'jaws', name: 'DENTAL PLAN', cry: 'OPEN WIDE' },
  { id: 'piano', name: 'PIANO RAIN', cry: 'ALL THE WRONG NOTES' },
  { id: 'ufo', name: 'ABDUCTION', cry: 'PROBING HOUR' },
  { id: 'laser', name: 'EVIL EYE', cry: 'IT SAW EVERYTHING' },
];
