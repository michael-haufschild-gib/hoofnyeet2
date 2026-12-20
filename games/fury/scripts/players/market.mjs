import {
  canTakePerk,
  GADGET_LEVELS,
  isGadget,
  perkLevel,
  PERK_IDS,
} from '../../src/sim/types/perk-ids.ts';
import { nextBribe } from '../../src/sim/gear/loot.ts';
import { recruitAt } from '../../src/sim/gear/crew.ts';
import { MOBILE_HZ, mobileStream } from './people.mjs';

const plans = {
  supercasual: ['first', 'costume', 'surprise'],
  regular: ['favourites'],
  enthusiast: ['rage', 'shell', 'crew'],
  speedrunner: ['rage', 'crew'],
};
const lists = {
  costume: 'wig honk frog sheepish honey feather disco teapot confetti',
  rage: 'vows honey disco teapot trifle feather discount lucky heavy long spring eyes auditor ghostly defib helmet honk lifering beater spikes flush udder pepper carbon rocket bees blackhole coil frog pinball aftershock dynamite fridge',
  shell:
    'defib helmet lifering ghostly honk udder flush tailwind spikes vows discount honey carbon valve rocket auditor pepper teapot heavy spring eyes disco blackhole trifle feather confetti lucky aftershock dynamite coil',
  crew: 'honk cod beans coil fridge frog sheepish discount ghostly helmet defib spikes lifering auditor heavy vows pepper carbon rocket valve flush spring long aftershock dynamite honey disco feather trifle',
};
function available(s, id) {
  if (!canTakePerk(s.perks, id)) return false;
  if (!isGadget(id) || perkLevel(s.perks, id) < GADGET_LEVELS - 1) return true;
  for (let stop = s.stop + 1; stop <= 33; stop++)
    if (recruitAt(stop) === id) return false;
  return true;
}

function shelf(s) {
  const { offer, rerolls, stop, perks } = s;
  const cost = nextBribe(s)?.cost;
  return {
    offer,
    rerolls,
    stop,
    perks,
    reroll: cost !== undefined && cost <= s.tally.coins,
  };
}
function choose(s, style, roll, preferred, limit) {
  const { offer } = s;
  if (style === 'first') return { pick: 0 };
  if (style === 'surprise') return { pick: Math.floor(offer.length * roll()) };
  const order = preferred.filter((id) => available(s, id));
  const ranks = offer.map((id) =>
    order.includes(id) ? order.indexOf(id) : PERK_IDS.length,
  );
  const best = Math.min(...ranks);
  if (
    s.reroll &&
    s.rerolls < limit &&
    best >= Math.min(order.length, 4 + s.rerolls)
  )
    return 'X';
  if (best === PERK_IDS.length && limit < 2)
    return { pick: Math.floor(offer.length * roll()) };
  return { pick: ranks.indexOf(best) };
}

/** Separate shop draws from hands. One participant keeps their tastes across campaigns. */
export function mobileMarket(person, pickStyle) {
  const { cohort, participant } = person;
  const roll = mobileStream('shop', cohort, participant);
  const options = plans[cohort];
  const style = pickStyle ?? options[participant % options.length];
  if (!Object.values(plans).flat().includes(style))
    throw new Error('Unknown perk plan ' + style);
  const favourites = PERK_IDS.map((id) => ({ id, key: roll() }))
    .sort((a, b) => a.key - b.key)
    .slice(0, 6)
    .map((x) => x.id);
  const list =
    style === 'favourites' ? favourites : (lists[style]?.split(' ') ?? []);
  const limit = { supercasual: 0, regular: 1, enthusiast: 2, speedrunner: 4 }[
    cohort
  ];
  const preferred = limit < 2 ? list : [...new Set([...list, ...PERK_IDS])];
  return {
    style,
    favourites: style === 'favourites' ? favourites : undefined,
    next: (s) => choose(shelf(s), style, roll, preferred, limit),
    pause: (s) =>
      person.snap(MOBILE_HZ * ((s.rerolls ? 0.65 : 1.4) + roll() * 1.8)),
  };
}
