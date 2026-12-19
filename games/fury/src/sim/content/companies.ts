import type { BossActor } from './bosses';
import type { TrackId } from '../chart/music';
import type { ActorId } from './roster';
import type { District, WorldId } from './worlds';

/** Casting slots the wave composer fills from a world's company. */
export type CastRole =
  | 'grunt'
  | 'runner'
  | 'tank'
  | 'flyer'
  | 'dodger'
  | 'thrower';

/** One world: its company, what its throwers throw, and its boss. */
export interface RealmDef {
  id: WorldId;
  cast: Record<CastRole, readonly ActorId[]>;
  shot: ActorId;
  boss: Exclude<BossActor, 'sun' | 'brenda'>;
  music: TrackId;
  /** Playback rate of the track, which also scales its tempo. */
  rate: number;
  /** Fraction of the backdrop's height where hooves meet the ground. */
  floor: number;
}

/** Each original company supplies its district’s band, gags and traveling players. */
export const HOME_CASTS: readonly (RealmDef & { id: District })[] = [
  {
    id: 'farm',
    cast: {
      grunt: ['sheep', 'palePig', 'hindMan', 'foreMan', 'wiener', 'panicWool'],
      runner: ['fireGoose', 'goose', 'costume'],
      tank: ['flexPig', 'fireWagon'],
      flyer: ['eggatha', 'porkchop'],
      dodger: ['buck', 'groom'],
      thrower: ['rooster'],
    },
    shot: 'panicEgg',
    boss: 'baler',
    music: 'farm',
    rate: 1,
    floor: 0.8,
  },
  {
    id: 'candy',
    cast: {
      grunt: ['frosty', 'pickle', 'sourTrio', 'pudding', 'toast', 'butter'],
      runner: ['ketchupQueen', 'frankfurter'],
      tank: ['donut', 'toaster'],
      flyer: ['hotcakes', 'dentures'],
      dodger: ['cranberry', 'omelette'],
      thrower: ['octoChef'],
    },
    shot: 'cake',
    boss: 'jaws',
    music: 'candy',
    rate: 1,
    floor: 0.82,
  },
  {
    id: 'carnival',
    cast: {
      grunt: ['pieClown', 'exposed', 'ballerina', 'topHat', 'aquaPenguin'],
      runner: ['banshee', 'auteur'],
      tank: ['sneezer', 'tuba'],
      flyer: ['flaps', 'bumble'],
      dodger: ['beachBall', 'dachshund'],
      thrower: ['magicRabbit'],
    },
    shot: 'tomato',
    boss: 'piano',
    music: 'carnival',
    rate: 1,
    floor: 0.8,
  },
  {
    id: 'office',
    cast: {
      grunt: [
        'stamp',
        'judgeEgg',
        'officer',
        'tailor',
        'printer',
        'alarmed',
        'moderator',
        'downsizer',
      ],
      runner: ['undertaker', 'tennisDoc'],
      tank: ['cabinet', 'copier'],
      flyer: ['honcho', 'airliner'],
      dodger: ['overEasy', 'hamper'],
      thrower: ['portraitist'],
    },
    shot: 'stamp',
    boss: 'officeGoose',
    music: 'office',
    rate: 1.1,
    floor: 0.84,
  },
  {
    id: 'moon',
    cast: {
      grunt: [
        'slug',
        'pilot',
        'saturn',
        'milkBlob',
        'wedge',
        'cheddar',
        'truther',
      ],
      runner: ['astroCow', 'mutation'],
      tank: ['moonique', 'brainJar'],
      flyer: ['vacant', 'beef'],
      dodger: ['bloomers', 'glitterBall'],
      thrower: ['ufo'],
    },
    shot: 'wedge',
    boss: 'mothership',
    music: 'moon',
    rate: 1.08,
    floor: 0.84,
  },
  {
    id: 'afterlife',
    cast: {
      grunt: ['skeleton', 'casket', 'cleanBones', 'bones', 'breaker', 'horns'],
      runner: ['ghost', 'undertaker'],
      tank: ['bling', 'organist'],
      flyer: ['quack', 'heartPilot'],
      dodger: ['pantaloons', 'groom'],
      thrower: ['bride'],
    },
    shot: 'bouquet',
    boss: 'reaper',
    music: 'afterlife',
    rate: 1.15,
    floor: 0.86,
  },
  {
    id: 'reef',
    cast: {
      grunt: ['siren', 'plunger', 'stopper', 'pearl', 'sudsy', 'soap', 'hoax'],
      runner: ['walrus', 'prawn'],
      tank: ['whale', 'bathtub'],
      flyer: ['pelican', 'dentures'],
      dodger: ['beachBall', 'soap'],
      thrower: ['octoChef'],
    },
    shot: 'stopper',
    boss: 'lobster',
    music: 'afterlife',
    rate: 1.2,
    floor: 0.84,
  },
  {
    id: 'feast',
    cast: {
      grunt: ['toast', 'breakfastPan', 'butter', 'gravy', 'banquetFork'],
      runner: ['frankfurter', 'rooster'],
      tank: ['cloche', 'grinder', 'platter'],
      flyer: ['hotcakes', 'beef'],
      dodger: ['cranberry', 'pudding'],
      thrower: ['ketchupQueen'],
    },
    shot: 'tomato',
    boss: 'turkey',
    music: 'farm',
    rate: 1.06,
    floor: 0.84,
  },
  {
    id: 'jurassic',
    cast: {
      grunt: ['hamlet', 'truffle', 'cardShark', 'plucked', 'intestines'],
      runner: ['flamingo', 'peacock'],
      tank: ['volcano', 'propeller'],
      flyer: ['pelican', 'bumble'],
      dodger: ['eggling', 'fossil'],
      thrower: ['cheddar'],
    },
    shot: 'fossil',
    boss: 'boar',
    music: 'office',
    rate: 1.16,
    floor: 0.84,
  },
  {
    id: 'opera',
    cast: {
      grunt: [
        'bass',
        'lungs',
        'kidney',
        'noodles',
        'rose',
        'vibrato',
        'podfather',
      ],
      runner: ['ballerina', 'banshee'],
      tank: ['tuba', 'grand'],
      flyer: ['chandelier', 'mask'],
      dodger: ['bell', 'topHat'],
      thrower: ['magicRabbit'],
    },
    shot: 'bell',
    boss: 'diva',
    music: 'carnival',
    rate: 1.05,
    floor: 0.86,
  },
  {
    id: 'gut',
    cast: {
      grunt: ['germ', 'friar', 'captain', 'queasy', 'screaming', 'parasol'],
      runner: ['strayEye', 'aceLiver'],
      tank: ['countKidney', 'gob'],
      flyer: ['nurse', 'glutton'],
      dodger: ['pill', 'platelet'],
      thrower: ['tapeworm'],
    },
    shot: 'molar',
    boss: 'appendix',
    music: 'moon',
    rate: 1.14,
    floor: 0.84,
  },
  {
    id: 'clock',
    cast: {
      grunt: [
        'alarm',
        'pendulum',
        'guinea',
        'dentist',
        'poodle',
        'hoover',
        'duty',
      ],
      runner: ['mutation', 'flatIron'],
      tank: ['nest', 'timeMachine', 'washer'],
      flyer: ['snooze', 'airliner'],
      dodger: ['cog', 'alarm'],
      thrower: ['guinea'],
    },
    shot: 'cog',
    boss: 'cuckoo',
    music: 'candy',
    rate: 1.04,
    floor: 0.84,
  },
];

/** The twelve wakes book their own opening line. */
export const WAKE_CASTS: Record<District, readonly ActorId[]> = {
  farm: ['casket', 'panicWool', 'sheep', 'foreMan', 'plucked', 'bones'],
  candy: [
    'dentist',
    'butter',
    'ballerina',
    'pudding',
    'rose',
    'toast',
    'moderator',
  ],
  carnival: ['skeleton', 'pieClown', 'topHat', 'hoover', 'aquaPenguin', 'bell'],
  office: ['germ', 'officer', 'stamp', 'screaming', 'alarmed', 'judgeEgg'],
  moon: [
    'breakfastPan',
    'pilot',
    'milkBlob',
    'slug',
    'toast',
    'saturn',
    'truther',
    'duty',
  ],
  afterlife: [
    'plunger',
    'skeleton',
    'sudsy',
    'casket',
    'aquaPenguin',
    'soap',
    'downsizer',
  ],
  reef: ['captain', 'stopper', 'plunger', 'cleanBones', 'pearl', 'soap'],
  feast: [
    'banquetFork',
    'frosty',
    'gravy',
    'breakfastPan',
    'bones',
    'sourTrio',
  ],
  jurassic: [
    'plucked',
    'hamlet',
    'truffle',
    'gravy',
    'wiener',
    'intestines',
    'hoax',
  ],
  opera: [
    'lungs',
    'vibrato',
    'bass',
    'rose',
    'ballerina',
    'panicWool',
    'podfather',
  ],
  gut: ['kidney', 'friar', 'germ', 'intestines', 'skeleton', 'lungs'],
  clock: [
    'alarm',
    'pendulum',
    'dentist',
    'horns',
    'judgeEgg',
    'casket',
    'duty',
  ],
};
