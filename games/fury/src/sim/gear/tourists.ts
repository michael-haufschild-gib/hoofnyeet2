import type { WorldId } from '../content/worlds';

type Gait = 'walk' | 'hop' | 'roll' | 'fly' | 'float' | 'drive';

const RED = 0xc81e2e;

/** One of the three characters on a world's postcard strip, left to right. */
function guest<W extends WorldId>(
  world: W,
  cell: 0 | 1 | 2,
  name: string,
  gait: Gait,
  h: number,
  blood = RED,
) {
  const sheet = `post/${world}` as const;
  return { art: { sheet, cell }, name, face: 0, gait, h, blood } as const;
}

/**
 * Holidaymakers. They turn up in small numbers once a run is properly under
 * way, and in coachloads on the second lap. A death notice quotes `name`.
 */
export const TOURISTS = {
  aceEgg: guest(
    'farm',
    0,
    'an egg with a pilot licence',
    'roll',
    104,
    0xffc928,
  ),
  roastRunner: guest('farm', 1, 'a roast chicken in trainers', 'walk', 110),
  gasPig: guest(
    'farm',
    2,
    'a pig flying on its own gas',
    'float',
    104,
    0x7ed321,
  ),
  swissPirate: guest('candy', 0, 'Captain Swiss Roll', 'walk', 120, 0xff7ab8),
  icingSteak: guest('candy', 1, 'a steak doing its own icing', 'walk', 112),
  toothFairy: guest(
    'candy',
    2,
    'the tooth fairy, armed',
    'float',
    112,
    0xff7ab8,
  ),
  chickenTrio: guest(
    'carnival',
    0,
    'a three-headed rubber chicken',
    'hop',
    112,
  ),
  clownShoe: guest('carnival', 1, 'a clown shoe with teeth', 'hop', 100),
  crocMaster: guest('carnival', 2, 'a crocodile ringmaster', 'walk', 120),
  eyeStack: guest('office', 0, 'middle management', 'hop', 116, 0xff7ab8),
  partyPrinter: guest(
    'office',
    1,
    'a printer at the office party',
    'hop',
    108,
    0x35323d,
  ),
  springSuit: guest('office', 2, 'an accountant on a spring', 'hop', 120),
  cartonCow: guest('moon', 0, 'a milk carton in orbit', 'float', 112, 0xf4f0e6),
  skateCheese: guest(
    'moon',
    1,
    'a cheese on a skateboard',
    'drive',
    108,
    0xffc928,
  ),
  tonguePlanet: guest(
    'moon',
    2,
    'a planet with a tongue',
    'float',
    108,
    0x7ed321,
  ),
  hauntedVac: guest(
    'afterlife',
    0,
    'a haunted vacuum cleaner',
    'drive',
    112,
    0x9fe8ff,
  ),
  deskBell: guest(
    'afterlife',
    1,
    'a bell nobody answered',
    'hop',
    104,
    0xf2b632,
  ),
  hellToaster: guest('afterlife', 2, 'a toaster from hell', 'hop', 112),
  plungedPuffer: guest(
    'reef',
    0,
    'a pufferfish, plunged',
    'float',
    104,
    0xffc928,
  ),
  shrimpBath: guest(
    'reef',
    1,
    'two shrimp in a royal toilet',
    'drive',
    112,
    0x9fe8ff,
  ),
  cactusCrab: guest('reef', 2, 'a crab king on a cactus', 'hop', 116),
  tuxTomato: guest('feast', 0, 'a tomato in black tie', 'walk', 112),
  octoWaiter: guest(
    'feast',
    1,
    'an octopus head waiter',
    'drive',
    116,
    0x3a2a5c,
  ),
  lodgerTurkey: guest(
    'feast',
    2,
    'a turkey with a lodger',
    'hop',
    116,
    0x9a531e,
  ),
  pantsPig: guest('jurassic', 0, 'a pig in its pants', 'hop', 108),
  baconCano: guest('jurassic', 1, 'a bacon volcano', 'hop', 120),
  rexRoyal: guest(
    'jurassic',
    2,
    'King Rex, who is gassy',
    'walk',
    120,
    0x7ed321,
  ),
  balletLeg: guest('opera', 0, 'one leg of a ballerina', 'hop', 116),
  hamletHen: guest('opera', 1, 'a chicken doing Hamlet', 'walk', 116),
  ramMaestro: guest('opera', 2, 'a ram conducting itself', 'walk', 116),
  trapezePony: guest('gut', 0, 'a pony on a trapeze', 'float', 112, 0xff7ab8),
  donutGut: guest('gut', 1, 'a stomach on a doughnut bender', 'hop', 112),
  looAngel: guest('gut', 2, 'the angel of toilet roll', 'float', 112, 0xf4f0e6),
  loudClock: guest(
    'clock',
    0,
    'a clock with a megaphone',
    'hop',
    108,
    0xf2b632,
  ),
  lieIn: guest('clock', 1, 'a clock having a lie-in', 'roll', 104, 0xf2b632),
  cuckooKing: guest('clock', 2, 'a cuckoo with a crown', 'hop', 116, 0xf2b632),
  mascara: guest(
    'hearse',
    0,
    'A sobbing sheep with mascara running down her cheeks',
    'walk',
    112,
  ),
  urnie: guest('hearse', 1, 'Uncle Ernie in a jar', 'hop', 113),
  stiff: guest('hearse', 2, 'a stag nailed to its inheritance', 'drive', 117),
  divorceCake: guest(
    'chapel',
    0,
    'a wedding cake signing divorce papers',
    'hop',
    113,
  ),
  drillBaby: guest(
    'chapel',
    1,
    'a decidedly unlicensed tooth fairy',
    'fly',
    102,
  ),
  flowerSnout: guest('chapel', 2, 'a sow at a shotgun wedding', 'walk', 121),
  rigor: guest('pier', 0, 'a wooden horse with rigor mortis', 'hop', 119),
  rigger: guest('pier', 1, 'a gull who stole the defibrillator', 'fly', 111),
  lastRide: guest('pier', 2, 'a corpse on the dodgems', 'drive', 109),
  bigToe: guest('morgue', 0, 'a big toe declared legally dead', 'hop', 120),
  icedHam: guest('morgue', 1, 'a ham frozen mid-scream', 'drive', 112),
  stBernard: guest(
    'morgue',
    2,
    'a rescue dog looking for a drink',
    'walk',
    116,
  ),
  crater: guest('nebula', 0, 'the man in the poached moon', 'roll', 105),
  rockette: guest('nebula', 1, 'a rocket with a soft centre', 'fly', 117),
  toastonaut: guest('nebula', 2, 'an astronaut on his last slice', 'walk', 118),
  soggy: guest('flume', 0, 'a lifeguard pronounced damp', 'walk', 112),
  cork: guest('flume', 1, 'a bung desperate to float', 'hop', 105),
  bellyFlop: guest('flume', 2, 'a turkey attempting a belly flop', 'fly', 116),
  poopDeck: guest('cistern', 0, 'the captain’s log', 'drive', 108),
  pegRoll: guest('cistern', 1, 'a bog roll on shore leave', 'walk', 113),
  narwhal: guest('cistern', 2, 'a narwhal with a bottle opener', 'fly', 111),
  zombieBurger: guest('diner', 0, 'a burger still mooing', 'hop', 119),
  shakes: guest('diner', 1, 'a milkshake going cold turkey', 'walk', 114),
  blackPudding: guest('diner', 2, 'a sausage in a body bag', 'drive', 107),
  emberPig: guest(
    'ashes',
    0,
    'the suckling pig that lit the grill',
    'walk',
    106,
  ),
  cornCoffin: guest(
    'ashes',
    1,
    'a cob with one hell of a dental plan',
    'hop',
    117,
  ),
  rotorRib: guest('ashes', 2, 'a rack of ribs on final approach', 'fly', 109),
  altoCrow: guest('aviary', 0, 'the late bird that got the worm', 'walk', 120),
  fanClub: guest('aviary', 1, 'a fan of terminal opera', 'fly', 114),
  cagey: guest('aviary', 2, 'a canary doing life', 'hop', 118),
  grief: guest('crypt', 0, 'a heart with serious family history', 'hop', 111),
  familyJewels: guest('crypt', 1, 'a pair of family jewels', 'roll', 106),
  brainDrain: guest('crypt', 2, 'a brain on unpaid leave', 'drive', 113),
  lastLight: guest('noon', 0, 'a candle with a death wish', 'hop', 114),
  deadRinger: guest('noon', 1, 'a bell with a human clapper', 'fly', 110),
  solarFlare: guest(
    'noon',
    2,
    'a sun on its way to its own funeral',
    'walk',
    119,
  ),
} as const;

/** Key of one holidaymaker. */
export type TouristId = keyof typeof TOURISTS;

/** Who is on holiday where. */
export const GUESTS: Record<WorldId, readonly TouristId[]> = {
  farm: ['aceEgg', 'roastRunner', 'gasPig'],
  candy: ['swissPirate', 'icingSteak', 'toothFairy'],
  carnival: ['chickenTrio', 'clownShoe', 'crocMaster'],
  office: ['eyeStack', 'partyPrinter', 'springSuit'],
  moon: ['cartonCow', 'skateCheese', 'tonguePlanet'],
  afterlife: ['hauntedVac', 'deskBell', 'hellToaster'],
  reef: ['plungedPuffer', 'shrimpBath', 'cactusCrab'],
  feast: ['tuxTomato', 'octoWaiter', 'lodgerTurkey'],
  jurassic: ['pantsPig', 'baconCano', 'rexRoyal'],
  opera: ['balletLeg', 'hamletHen', 'ramMaestro'],
  gut: ['trapezePony', 'donutGut', 'looAngel'],
  clock: ['loudClock', 'lieIn', 'cuckooKing'],
  hearse: ['mascara', 'urnie', 'stiff'],
  chapel: ['divorceCake', 'drillBaby', 'flowerSnout'],
  pier: ['rigor', 'rigger', 'lastRide'],
  morgue: ['bigToe', 'icedHam', 'stBernard'],
  nebula: ['crater', 'rockette', 'toastonaut'],
  flume: ['soggy', 'cork', 'bellyFlop'],
  cistern: ['poopDeck', 'pegRoll', 'narwhal'],
  diner: ['zombieBurger', 'shakes', 'blackPudding'],
  ashes: ['emberPig', 'cornCoffin', 'rotorRib'],
  aviary: ['altoCrow', 'fanClub', 'cagey'],
  crypt: ['grief', 'familyJewels', 'brainDrain'],
  noon: ['lastLight', 'deadRinger', 'solarFlare'],
};

/**
 * Share of a wave's foot soldiers who are tourists at a difficulty level:
 * none in the first four worlds, a few after that, a coach party on lap two.
 */
export function guestShare(level: number) {
  if (level >= 44) return 0.45;
  return level >= 12 ? 0.14 : 0;
}
