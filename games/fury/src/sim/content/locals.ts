/** Six cutouts per late-tour sheet, in order of their first appearance. */
export const LOCAL_SHEETS = {
  bearers: 192,
  carried: 192,
  pals: 192,
  pals2: 192,
  springs: 192,
  sprung: 192,
  bellows: 192,
} as const;

const RED = 0xc81e2e;
const PINK = 0xff7ab8;
const MIST = 0x9fe8ff;
const YOLK = 0xffc928;
const BRASS = 0xf2b632;
const SYRUP = 0x9a531e;

function local(
  sheet: keyof typeof LOCAL_SHEETS,
  cell: number,
  name: string,
  gait: 'walk' | 'hop' | 'drive' | 'roll' | 'float',
  h: number,
  blood: number,
) {
  return { art: { sheet, cell }, name, face: -1, gait, h, blood } as const;
}

/** Second- and third-tour walk-ons, travelling companions and detachable parts. */
export const LOCAL_CAST = {
  pallboar: local('bearers', 0, 'a pallboarer', 'drive', 114, RED),
  guardToast: local(
    'bearers',
    1,
    'a toast soldier on egg duty',
    'walk',
    112,
    YOLK,
  ),
  ashBanger: local('bearers', 2, 'a well-hung banger', 'walk', 112, RED),
  yolkPorter: local(
    'bearers',
    3,
    'a bollock in bunny slippers',
    'walk',
    112,
    YOLK,
  ),
  pigeonPost: local(
    'bearers',
    4,
    'a pigeon with a special delivery',
    'walk',
    114,
    RED,
  ),
  syrupBandit: local('bearers', 5, 'a short-order bin rat', 'walk', 110, SYRUP),
  coffinLid: local('carried', 0, 'a stiff after a lift', 'roll', 76, RED),
  eggTray: local('carried', 1, 'a fried egg at attention', 'roll', 72, YOLK),
  grill: local('carried', 2, 'a barbecue on the run', 'roll', 78, RED),
  spareShell: local('carried', 3, 'a spare arse shell', 'roll', 78, YOLK),
  eggParcel: local('carried', 4, 'first-class cock', 'roll', 80, YOLK),
  falsePancake: local(
    'carried',
    5,
    'a pancake wearing Grandpa’s teeth',
    'roll',
    74,
    SYRUP,
  ),
  goldMint: local('pals', 0, 'a mint with a gold filling', 'hop', 98, PINK),
  lastKetchup: local('pals', 1, 'the last squirt of ketchup', 'walk', 106, RED),
  litTaper: local('pals', 2, 'a candle burning at both ends', 'hop', 106, YOLK),
  stuffedHen: local('pals', 3, 'a stuffed hen', 'hop', 100, YOLK),
  fossilLeg: local('pals', 4, 'a fossilised drumstick', 'walk', 104, RED),
  nursePin: local('pals', 5, 'a bowling pin with forceps', 'walk', 106, RED),
  debtMint: local('pals2', 0, 'the dental bill', 'hop', 98, MIST),
  lastMustard: local(
    'pals2',
    1,
    'the mustard to your hot dog',
    'walk',
    106,
    YOLK,
  ),
  meltedTaper: local('pals2', 2, 'the late Mr Wick', 'hop', 100, PINK),
  stuffedDuck: local(
    'pals2',
    3,
    'a duck stuffed up a chicken',
    'hop',
    100,
    MIST,
  ),
  grannyLeg: local('pals2', 4, 'Granny’s good leg', 'walk', 104, RED),
  babyPin: local('pals2', 5, 'a freshly laid bowling pin', 'hop', 94, PINK),
  graveMole: local('springs', 0, 'a wind-up gravedigger', 'hop', 116, RED),
  snorkelBones: local('springs', 1, 'a very poor swimmer', 'hop', 116, MIST),
  wakeUp: local('springs', 2, 'a wake-up call from hell', 'hop', 112, BRASS),
  springChicken: local(
    'springs',
    3,
    'a chicken with a key up its arse',
    'hop',
    114,
    YOLK,
  ),
  poultrygeist: local('springs', 4, 'a poultrygeist', 'hop', 112, MIST),
  midwife: local('springs', 5, 'a pig on a tuning fork', 'hop', 120, PINK),
  velvetHat: local('sprung', 0, 'a hat full of mole', 'hop', 86, RED),
  duckRing: local('sprung', 1, 'a duck with a hole in it', 'float', 88, YOLK),
  looseBell: local('sprung', 2, 'a loose bell', 'hop', 86, BRASS),
  bareEgg: local('sprung', 3, 'a bare-arsed egg', 'hop', 94, YOLK),
  looseHalo: local('sprung', 4, 'a secondhand halo', 'float', 88, BRASS),
  looseWig: local('sprung', 5, 'a wig with a moustache', 'hop', 88, PINK),
  gloveYeti: local(
    'bellows',
    0,
    'an ice-cold prostate exam',
    'walk',
    118,
    MIST,
  ),
  ballcock: local('bellows', 1, 'Captain Ballcock', 'hop', 112, BRASS),
  tenor: local('bellows', 2, 'a tenor’s last breath', 'walk', 116, RED),
  fever: local('bellows', 3, 'an arse thermometer', 'hop', 114, RED),
  enemaSponge: local(
    'bellows',
    4,
    'a sponge full of other people’s bathwater',
    'walk',
    112,
    MIST,
  ),
  goosePump: local(
    'bellows',
    5,
    'a goose with a foot pump',
    'walk',
    116,
    BRASS,
  ),
} as const;
