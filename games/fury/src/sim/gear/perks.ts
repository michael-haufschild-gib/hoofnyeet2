import type { PerkId } from '../types/perk-ids';
import { baseMods, type Mods } from './mods';
import { RELICS } from './relics';

/**
 * Upgrades offered between worlds. `id` doubles as the icon name under
 * /arcade/gear, and `apply` folds the perk into a run's modifiers.
 */
const CORE = [
  {
    id: 'long',
    name: 'Long Legs',
    blurb: 'Kick from a quarter further away.',
    apply: (m: Mods) => {
      m.reach *= 1.25;
    },
  },
  {
    id: 'lucky',
    name: 'Sweet Spot',
    blurb: 'The PERFECT zone is 40% bigger.',
    apply: (m: Mods) => {
      m.sweet *= 1.4;
    },
  },
  {
    id: 'pinball',
    name: 'Bowling Shoes',
    blurb: 'Line drives bowl through two more victims.',
    apply: (m: Mods) => {
      m.pierce += 2;
      m.driveSpan *= 1.5;
    },
  },
  {
    id: 'dynamite',
    name: 'Dynamite Hooves',
    blurb: 'Every 8th kill explodes.',
    apply: (m: Mods) => {
      m.blastEvery = 8;
    },
  },
  {
    id: 'beans',
    name: 'Bean Propulsion',
    blurb: 'Farts on the beat. Lethal at range. A whiff lets one rip too.',
    apply: (m: Mods) => {
      m.beans = true;
    },
  },
  {
    id: 'helmet',
    name: 'Thick Skull',
    blurb: 'Shrug off the first hit of every wave.',
    apply: (m: Mods) => {
      m.helmet = true;
    },
  },
  {
    id: 'defib',
    name: 'Defibrillator',
    blurb: 'Die once a level. Come back angrier.',
    apply: (m: Mods) => {
      m.defib = true;
    },
  },
  {
    id: 'udder',
    name: 'Second Stomach',
    blurb: 'Take one more hit before you are glue.',
    apply: () => {},
  },
  {
    id: 'pepper',
    name: 'Hot Sauce',
    blurb: 'The SUPER meter fills 60% faster.',
    apply: (m: Mods) => {
      m.furyGain *= 1.6;
    },
  },
  {
    id: 'disco',
    name: 'Disco Fever',
    blurb: 'A RAMPAGE lasts half as long again.',
    apply: (m: Mods) => {
      m.furyTime *= 1.5;
    },
  },
  {
    id: 'magnet',
    name: 'Coin Magnet',
    blurb: 'Double coins.',
    apply: (m: Mods) => {
      m.coins *= 2;
    },
  },
  {
    id: 'bees',
    name: 'Bees',
    blurb: 'A PERFECT sends bees after the other side.',
    apply: (m: Mods) => {
      m.bees = true;
    },
  },
  {
    id: 'piano',
    name: 'Piano Lessons',
    blurb: 'Every 20th combo drops a piano on the crowd.',
    apply: (m: Mods) => {
      m.pianoEvery = 20;
    },
  },
  {
    id: 'rubber',
    name: 'Rubber Bones',
    blurb: 'Line drives bounce back for a second pass.',
    apply: (m: Mods) => {
      m.rubber = true;
    },
  },
  {
    id: 'heavy',
    name: 'Lead Shoes',
    blurb: 'Every kick hits one harder. Tanks hate it.',
    apply: (m: Mods) => {
      m.damage += 1;
    },
  },
  {
    id: 'spring',
    name: 'Springy Knees',
    blurb: 'Recover from a whiff twice as fast.',
    apply: (m: Mods) => {
      m.whiff *= 0.5;
    },
  },
  {
    id: 'jury',
    name: 'Bribed Judges',
    blurb: 'Half as many points again. For everything.',
    apply: (m: Mods) => {
      m.score *= 1.5;
    },
  },
  {
    id: 'blackhole',
    name: 'Pocket Black Hole',
    blurb: 'Getting hit deletes everyone. Once per world.',
    apply: (m: Mods) => {
      m.blackhole = true;
    },
  },
  {
    id: 'molar',
    name: 'Tooth Fairy',
    blurb: 'Every kill coughs up a coin.',
    apply: (m: Mods) => {
      m.teeth = true;
    },
  },
  {
    id: 'rocket',
    name: 'Head Start',
    blurb: 'Begin every level with half a SUPER.',
    apply: (m: Mods) => {
      m.headStart = 0.5;
    },
  },
  {
    id: 'cupid',
    name: 'Good Samaritan',
    blurb: 'Sparing a VIP patches you up completely.',
    apply: (m: Mods) => {
      m.vipHeal = 9;
    },
  },
  {
    id: 'sheepish',
    name: 'Sheep Cannon',
    blurb: 'Fires a sheep down the busier lane. It bowls.',
    apply: () => {},
  },
  {
    id: 'cod',
    name: 'Cold Knuckle Sandwich',
    blurb: 'A spring-loaded glove punches whoever gets close.',
    apply: () => {},
  },
  {
    id: 'coil',
    name: 'Curly Coil',
    blurb: 'Zaps the nearest victim, on the beat, forever.',
    apply: () => {},
  },
  {
    id: 'honk',
    name: 'Guard Goose',
    blurb: 'Bites the next thing that would hurt you. Recharges.',
    apply: () => {},
  },
  {
    id: 'fridge',
    name: 'Falling Fridge',
    blurb: 'Drops a fridge on the thickest part of the queue.',
    apply: () => {},
  },
  {
    id: 'frog',
    name: 'Plague of Frogs',
    blurb: 'It rains frogs on them. They are heavy frogs.',
    apply: () => {},
  },
] as const;

/** Every perk a run can be offered, in the order of PERK_IDS. */
export const PERKS = [...CORE, ...RELICS] as const satisfies readonly {
  readonly id: PerkId;
}[];

/** The catalogue entry behind a perk id. */
export function perkDef(perk: PerkId) {
  const found = PERKS.find((entry) => entry.id === perk);
  if (!found) throw new Error('Unknown perk ' + perk);
  return found;
}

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

/** Folds every held perk into one set of modifiers. */
export function modsFor(perks: readonly PerkId[]): Mods {
  const mods = baseMods();
  for (const perk of new Set(perks)) perkDef(perk).apply(mods);
  return mods;
}

/** Perks the run can still take, drawn with the supplied generator. */
export function perkOffer(
  held: readonly PerkId[],
  roll: () => number,
  count = 3,
) {
  const pool = PERKS.map((entry) => entry.id).filter((perk) => {
    const cap = isGadget(perk) ? GADGET_LEVELS : 1;
    return perkLevel(held, perk) < cap;
  });
  const offer: PerkId[] = [];
  while (offer.length < count && pool.length > 0) {
    const [pick] = pool.splice(Math.floor(roll() * pool.length), 1);
    if (pick) offer.push(pick);
  }
  return offer;
}
