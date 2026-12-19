import { isGadget, type PerkId } from '../sim/types/perk-ids';

/** Three places to hang the kit and a fourth where it takes the force of the kick. */
export type OutfitPage =
  | 'bridle'
  | 'farrier'
  | 'tack'
  | 'saddlebag'
  | 'coldcase'
  | 'promotions'
  | 'sidecar';

const SHOES = [
  'heavy',
  'pinball',
  'rubber',
  'trifle',
  'spikes',
  'dynamite',
  'long',
  'spring',
  'beater',
  'lucky',
] as const;

type Shod = (typeof SHOES)[number];

/** Parts in their atlas order, including the two ends of the wedding veil and the cannon crew. */
export const FITTINGS = {
  helmet: ['bridle', 0],
  wig: ['bridle', 1],
  vows: ['bridle', 2],
  feather: ['bridle', 3],
  eyes: ['bridle', 4],
  disco: ['bridle', 5],
  bees: ['bridle', 6],
  molar: ['bridle', 7],
  cupid: ['bridle', 8],
  tailwind: ['bridle', 10],
  beans: ['sidecar', 0],
  fridge: ['sidecar', 4],
  frog: ['sidecar', 5],
  coil: ['sidecar', 6],
  sheepish: ['sidecar', 7],
  cod: ['sidecar', 9],
  honk: ['sidecar', 10],
  rocket: ['sidecar', 11],
  defib: ['saddlebag', 0],
  udder: ['saddlebag', 1],
  pepper: ['saddlebag', 2],
  magnet: ['saddlebag', 3],
  piano: ['saddlebag', 4],
  jury: ['saddlebag', 5],
  blackhole: ['saddlebag', 6],
  aftershock: ['saddlebag', 7],
  teapot: ['saddlebag', 8],
  valve: ['saddlebag', 9],
  honey: ['saddlebag', 10],
  lifering: ['saddlebag', 11],
  auditor: ['tack', 0],
  carbon: ['tack', 1],
  confetti: ['tack', 2],
  discount: ['tack', 3],
  flush: ['tack', 4],
  ghostly: ['tack', 5],
  salvage: ['tack', 6],
} as const satisfies Record<
  Exclude<PerkId, Shod>,
  readonly [OutfitPage, number]
>;

/** Gear above the knees. */
export type Fitting = keyof typeof FITTINGS;

/** Shoes live on the bent and straight leg drawings. Everything else rides a joint. */
export function onFoot(id: PerkId): id is Shod {
  return !(id in FITTINGS);
}

/** A fitted part doubles as the icon while its individual illustration is unavailable. */
export function outfitCell(id: PerkId): readonly [OutfitPage, number] {
  return onFoot(id) ? ['farrier', SHOES.indexOf(id)] : FITTINGS[id];
}

/** Purchase order picks the newest piece. Repeats select its promotion. @hot */
export function sameOutfit(a: readonly PerkId[], b: readonly PerkId[]) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** Pages needed by the current offer or checkpoint, including the girth the pouches hang from. */
export function outfitPages(perks: readonly PerkId[]) {
  const pages = new Set<OutfitPage>();
  for (const [i, id] of perks.entries()) {
    const page = onFoot(id) ? 'farrier' : FITTINGS[id][0];
    pages.add(page);
    if (id === 'fridge') pages.add('coldcase');
    if (page === 'saddlebag') pages.add('tack');
    if (isGadget(id) && perks.indexOf(id) !== i) pages.add('promotions');
  }
  return pages;
}
