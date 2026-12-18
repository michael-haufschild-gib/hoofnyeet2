/**
 * Every perk's id in catalogue order: games/fury/src/sim/gear/perks.ts#PERKS
 * holds one entry for each, in this order. Saves check the perks they read
 * against it without the catalogue.
 */
export const PERK_IDS = [
  'long',
  'lucky',
  'pinball',
  'dynamite',
  'beans',
  'helmet',
  'defib',
  'udder',
  'pepper',
  'disco',
  'magnet',
  'bees',
  'piano',
  'rubber',
  'heavy',
  'spring',
  'jury',
  'blackhole',
  'molar',
  'rocket',
  'cupid',
  'sheepish',
  'cod',
  'coil',
  'honk',
  'fridge',
  'frog',
  'aftershock',
  'auditor',
  'beater',
  'carbon',
  'confetti',
  'discount',
  'eyes',
  'feather',
  'flush',
  'ghostly',
  'honey',
  'lifering',
  'salvage',
  'spikes',
  'tailwind',
  'teapot',
  'trifle',
  'valve',
  'vows',
  'wig',
] as const;

/** Stable key of one perk; also its icon file name. */
export type PerkId = (typeof PERK_IDS)[number];

/** Perks that are machines: they fire on their own and can be taken again. */
export const GADGETS = [
  'beans',
  'sheepish',
  'cod',
  'coil',
  'honk',
  'fridge',
  'frog',
] as const;

/** Key of one machine. */
export type GadgetId = (typeof GADGETS)[number];

/** Times a machine can be taken; each makes it fire sooner and harder. */
export const GADGET_LEVELS = 3;

/** Narrows a perk to a machine. */
export function isGadget(perk: PerkId): perk is GadgetId {
  return GADGETS.some((id) => id === perk);
}

/** How many copies of a perk a run holds. */
export function perkLevel(held: readonly PerkId[], perk: PerkId) {
  return held.filter((entry) => entry === perk).length;
}

/** The shop and save reader allow one of each item and three levels per machine. */
export function canTakePerk(held: readonly PerkId[], perk: PerkId) {
  const cap = isGadget(perk) ? GADGET_LEVELS : 1;
  return perkLevel(held, perk) < cap;
}
