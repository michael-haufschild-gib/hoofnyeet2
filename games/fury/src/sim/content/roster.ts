import { ENCORE_CAST, ENCORE_ROUNDS, ENCORE_SHEETS } from './encores';
import { LOCAL_CAST, LOCAL_SHEETS } from './locals';
import { TOURISTS } from '../gear/tourists';

/**
 * Everyone who can walk into a kick. Each entry names its artwork, the way the
 * art faces, how it moves, how tall it stands in world units and what colour
 * it leaks. The wave composer casts from this table through games/fury/src/sim/content/realms.ts.
 */

/** Six-cell character sheets under /arcade, with the edge of one square cell. */
export const SHEETS = {
  crew: 256,
  cargo: 160,
  broadside: 224,
  menagerie: 192,
  riot: 256,
  'organ-recital': 192,
  discotheque: 160,
  workshop: 224,
  vaudeville: 224,
  giblets: 192,
  laundry: 192,
  diner: 192,
  ceremony: 192,
  haberdashery: 192,
  streetlight: 256,
  airsick: 192,
  'blood-drive': 224,
  dentition: 224,
  'house-calls': 192,
  supper: 192,
  birdbrain: 192,
  pantomime: 224,
  honours: 192,
  specimens: 192,
  laboratory: 192,
  'kit-reef': 224,
  'kit-feast': 224,
  'kit-jurassic': 224,
  'kit-opera': 224,
  'kit-gut': 224,
  'kit-clock': 224,
  'kit-solar': 224,
  'kit-bubbles': 224,
  'kit-cinema': 192,
  'kit-billiards': 256,
  'kit-saucer': 192,
  bank: 160,
  'flying-pigs': 192,
  'skill-acts': 192,
  'post/farm': 224,
  'post/candy': 224,
  'post/carnival': 224,
  'post/office': 224,
  'post/moon': 224,
  'post/afterlife': 224,
  'post/reef': 224,
  'post/feast': 224,
  'post/jurassic': 224,
  'post/opera': 224,
  'post/gut': 224,
  'post/clock': 224,
  'post/hearse': 224,
  'post/chapel': 224,
  'post/pier': 224,
  'post/morgue': 224,
  'post/nebula': 224,
  'post/flume': 224,
  'post/cistern': 224,
  'post/diner': 224,
  'post/ashes': 224,
  'post/aviary': 224,
  'post/crypt': 224,
  'post/noon': 224,
  ...LOCAL_SHEETS,
  ...ENCORE_SHEETS,
} as const;

/** Name of one character sheet. */
export type SheetId = keyof typeof SHEETS;

/** How an attacker carries itself on the way in. Presentation only. */
export type Gait = 'walk' | 'hop' | 'roll' | 'fly' | 'float' | 'drive';

/** Where an actor's picture lives: a sheet cell or a file of its own. */
export type ActorArt = { sheet: SheetId; cell: number } | { file: string };

/** One castable character. `face` is 1 when the art looks right, -1 left, 0 at the camera. */
export interface ActorDef {
  art: ActorArt;
  name: string;
  face: -1 | 0 | 1;
  gait: Gait;
  h: number;
  blood: number;
}

const RED = 0xc81e2e;
const SLIME = 0x7ed321;
const YOLK = 0xffc928;
const ICING = 0xff7ab8;
const INK = 0x3a2a5c;
const ECTO = 0x9fe8ff;
const OIL = 0x35323d;
const GRAVY = 0x9a531e;
const BRASS = 0xf2b632;

type Face = ActorDef['face'];

function cel(
  sheet: SheetId,
  cell: number,
  name: string,
  face: Face,
  gait: Gait,
  h: number,
  blood = RED,
): ActorDef {
  return { art: { sheet, cell }, name, face, gait, h, blood };
}

function solo(
  file: string,
  name: string,
  face: Face,
  gait: Gait,
  h: number,
  blood = RED,
): ActorDef {
  return {
    art: { file: '/art/' + file + '.webp' },
    name,
    face,
    gait,
    h,
    blood,
  };
}

/** The cast. Keys are stable ids; a run's death notice quotes `name`. */
export const ACTORS = {
  sheep: solo('sprites/sheep', 'a sheep', 1, 'hop', 104),
  goose: solo('sprites/goose', 'a goose in a bow tie', -1, 'walk', 100),
  skeleton: solo('sprites/skeleton', 'a horse skeleton', 1, 'walk', 118, ECTO),
  ghost: solo('sprites/ghost', 'a horse ghost', 1, 'float', 112, ECTO),
  ufo: solo('sprites/ufo', 'a flying saucer', -1, 'fly', 104, SLIME),
  mothership: solo('sprites/ufo', 'the Udder Mothership', -1, 'fly', 300),
  donut: solo('sprites/donut', 'a carnivorous doughnut', 0, 'roll', 150, ICING),
  cabinet: solo('sprites/cabinet', 'a filing cabinet', 0, 'drive', 150, INK),
  rescue: solo('sprites/rescue', 'the ambulance', -1, 'drive', 120),
  tnt: solo('sprites/tnt', 'a crate of dynamite', 0, 'hop', 78, OIL),
  baler: solo('sprites/baler', 'Commissioner Combine', -1, 'drive', 300, OIL),
  jaws: solo('sprites/jaws', 'The Jawbreaker', 0, 'hop', 300, ICING),
  piano: solo('sprites/piano', 'The Pianomancer', 0, 'hop', 300, OIL),
  officeGoose: solo(
    'sprites/officeGoose',
    'Human Resources Goose',
    -1,
    'drive',
    300,
    INK,
  ),
  reaper: solo(
    'sprites/reaper',
    'the Lifeguard of Death',
    0,
    'float',
    300,
    ECTO,
  ),
  blender: solo('carnage/lunar-blender', 'the Lunar Blender', 0, 'fly', 300),
  organCart: solo('carnage/organ-cart', 'the Organ Cart', -1, 'drive', 300),
  copier: solo('carnage/copier', 'a hungry copier', 0, 'drive', 150, INK),
  bouquet: solo('carnage/bouquet', 'a carnivorous bouquet', 0, 'roll', 80),
  popcorn: solo('carnage/popcorn', 'The Concession', 0, 'hop', 300),
  toasterBoss: solo(
    'carnage/soul-toaster',
    'the Soul Toaster',
    0,
    'hop',
    300,
    ECTO,
  ),
  eggatha: cel('crew', 0, 'a hysterical chicken', 1, 'fly', 104),
  porkchop: cel('crew', 1, 'a flying pig', 1, 'fly', 108),
  flaps: cel('crew', 2, 'a clown seal', 1, 'fly', 108),
  honcho: cel('crew', 3, 'a goose in middle management', 1, 'fly', 112, INK),
  moonique: cel('crew', 4, 'a space cow', 1, 'walk', 160),
  quack: cel('crew', 5, 'an angel duck', 1, 'fly', 104, YOLK),
  panicEgg: cel('cargo', 0, 'a panicking egg', 0, 'roll', 70, YOLK),
  frosty: cel('cargo', 1, 'a doughnut', 0, 'roll', 96, ICING),
  beachBall: cel('cargo', 2, 'a beach ball', 0, 'roll', 96, ECTO),
  stamp: cel('cargo', 3, 'a rubber stamp', 0, 'hop', 92, INK),
  wedge: cel('cargo', 4, 'a wedge of cheese', 0, 'hop', 92, YOLK),
  soap: cel('cargo', 5, 'a bar of soap', 0, 'hop', 92, ECTO),
  panicWool: cel('broadside', 0, 'a screaming sheep', 0, 'hop', 108),
  grand: cel('broadside', 1, 'a grand piano', 0, 'drive', 160, OIL),
  heartPilot: cel('broadside', 4, 'a flying heart', 0, 'fly', 96),
  wiener: cel('menagerie', 0, 'a wasp dachshund', 1, 'walk', 92),
  flamingo: cel('menagerie', 1, 'a knotted flamingo', -1, 'walk', 118),
  walrus: cel('menagerie', 2, 'a diving walrus', -1, 'hop', 100),
  bumble: cel('menagerie', 3, 'a furious bee', 1, 'fly', 96, YOLK),
  pelican: cel('menagerie', 4, 'a pelican aviator', -1, 'fly', 108),
  cardShark: cel('menagerie', 5, 'a card shark', -1, 'walk', 112, SLIME),
  fireWagon: cel('riot', 0, 'a fire engine', 1, 'drive', 160, OIL),
  pieClown: cel('riot', 1, 'a pie clown', -1, 'walk', 116, ICING),
  cake: cel('riot', 2, 'a cream pie', 0, 'roll', 72, ICING),
  banshee: cel('riot', 4, 'a punk banshee', 1, 'float', 112, SLIME),
  fireGoose: cel('riot', 5, 'a fire goose', 1, 'walk', 106),
  bass: cel('organ-recital', 0, 'a baritone heart', 0, 'walk', 104),
  lungs: cel('organ-recital', 1, 'a pair of tenor lungs', 0, 'walk', 104),
  kidney: cel('organ-recital', 2, 'a singing kidney', 0, 'walk', 104),
  noodles: cel('organ-recital', 3, 'a bowel soprano', 0, 'walk', 104),
  breaker: cel('organ-recital', 5, 'a skull in a cap', -1, 'hop', 100, ECTO),
  bling: cel('discotheque', 0, 'a ribcage with a chain', 0, 'hop', 150, ECTO),
  boomBox: cel('discotheque', 1, 'a boom box', 0, 'hop', 150, OIL),
  glitterBall: cel('discotheque', 3, 'a glitter ball', 0, 'roll', 92, ECTO),
  horns: cel('discotheque', 4, 'a skeleton hand', 0, 'hop', 100, ECTO),
  officer: cel('workshop', 2, 'a rabbit constable', -1, 'walk', 112),
  prawn: cel('workshop', 3, 'a cowboy prawn', -1, 'walk', 110, ICING),
  hamper: cel('workshop', 4, 'a picnic hamper', 0, 'hop', 104, GRAVY),
  bathtub: cel('workshop', 1, 'a bathtub', 0, 'drive', 150, ECTO),
  magicRabbit: cel('vaudeville', 1, 'a stage magician', 0, 'walk', 116),
  topHat: cel('vaudeville', 2, 'a top hat', 0, 'hop', 104, INK),
  tuba: cel('vaudeville', 3, 'a tuba', 1, 'hop', 150, BRASS),
  ballerina: cel('vaudeville', 4, 'a pig ballerina', -1, 'walk', 112),
  intestines: cel('giblets', 0, 'a walking brain', 1, 'walk', 112),
  strayEye: cel('giblets', 1, 'a stray eyeball', 1, 'hop', 104),
  carnivore: cel('giblets', 3, 'a pair of lips', 0, 'hop', 104),
  pulse: cel('giblets', 4, 'a boxing heart', 0, 'walk', 108),
  washer: cel('laundry', 0, 'a washing machine', 0, 'drive', 150, ECTO),
  pantaloons: cel('laundry', 1, 'a pair of pantaloons', 0, 'float', 96, ECTO),
  hoover: cel('laundry', 3, 'a vacuum cleaner', -1, 'drive', 108, OIL),
  flatIron: cel('laundry', 4, 'a steam iron', -1, 'drive', 100, OIL),
  poodle: cel('laundry', 5, 'a poodle', -1, 'walk', 108),
  octoChef: cel('diner', 0, 'an octopus chef', 0, 'walk', 120, INK),
  hotcakes: cel('diner', 1, 'a stack of pancakes', 0, 'fly', 96, GRAVY),
  grinder: cel('diner', 2, 'a meat grinder', -1, 'drive', 150),
  cheddar: cel('diner', 3, 'a cheese wizard', 1, 'walk', 108, YOLK),
  toaster: cel('diner', 4, 'a toaster', 0, 'hop', 104, OIL),
  pickle: cel('diner', 5, 'a pickle in a top hat', 0, 'walk', 108, SLIME),
  judgeEgg: cel('ceremony', 0, 'an egg magistrate', -1, 'walk', 110, YOLK),
  casket: cel('ceremony', 1, 'a walking casket', 0, 'walk', 116),
  bride: cel('ceremony', 2, 'a rhino bride', -1, 'walk', 120),
  groom: cel('ceremony', 3, 'a frog groom', 1, 'hop', 108, SLIME),
  undertaker: cel('ceremony', 4, 'a plucked undertaker', -1, 'walk', 110),
  tailor: cel('haberdashery', 0, 'a badger tailor', 1, 'walk', 110),
  alarmed: cel('haberdashery', 2, 'an alarmed badger', 0, 'walk', 110),
  cleanBones: cel('haberdashery', 3, 'a badger skeleton', 0, 'walk', 110, ECTO),
  smooch: cel('streetlight', 2, 'the lady in red', -1, 'walk', 150, ICING),
  captain: cel('airsick', 0, 'a stomach captain', 0, 'walk', 104),
  queasy: cel('airsick', 1, 'a queasy stomach', 0, 'walk', 104, SLIME),
  screaming: cel('airsick', 2, 'a screaming stomach', 0, 'walk', 104),
  aceLiver: cel('airsick', 3, 'a flying-ace liver', 1, 'walk', 104),
  platelet: cel('airsick', 4, 'a peckish platelet', 0, 'hop', 100),
  parasol: cel('airsick', 5, 'a spleen with a parasol', 0, 'walk', 104),
  nurse: cel('blood-drive', 0, 'a mosquito nurse', -1, 'fly', 104),
  glutton: cel('blood-drive', 1, 'an engorged mosquito', -1, 'fly', 112),
  flexPig: cel('blood-drive', 3, 'a wrestling pig', 0, 'walk', 160),
  palePig: cel('blood-drive', 4, 'an anaemic pig', 1, 'walk', 112),
  buck: cel('dentition', 0, 'a buck-toothed squirrel', 1, 'hop', 104),
  bones: cel('dentition', 3, 'a tooth-fairy skeleton', 1, 'walk', 108, ECTO),
  dentist: cel('dentition', 4, 'a rabbit dentist', -1, 'walk', 112),
  airliner: cel('house-calls', 0, 'a small airliner', -1, 'fly', 104, OIL),
  tennisDoc: cel('house-calls', 1, 'a tennis doctor', 1, 'walk', 110),
  dachshund: cel('house-calls', 2, 'a balloon dog', -1, 'hop', 100, ICING),
  stork: cel('house-calls', 3, 'the stork', 1, 'fly', 112),
  countKidney: cel('house-calls', 4, 'Count Kidney', 0, 'walk', 150),
  breakfastPan: cel('supper', 0, 'a fried egg', 0, 'hop', 96, YOLK),
  platter: cel('supper', 1, 'a silver cloche', 0, 'hop', 150, GRAVY),
  sourTrio: cel('supper', 2, 'three sour pickles', 0, 'hop', 104, SLIME),
  banquetFork: cel('supper', 3, 'a banquet fork', 0, 'hop', 108, GRAVY),
  toast: cel('supper', 4, 'a slice of angry toast', 0, 'walk', 108, YOLK),
  ketchupQueen: cel('supper', 5, 'the ketchup queen', -1, 'fly', 108),
  aquaPenguin: cel('birdbrain', 0, 'a penguin on a ball', 0, 'roll', 110),
  sneezer: cel('birdbrain', 1, 'a ruffled elephant', 0, 'walk', 160),
  exposed: cel('birdbrain', 2, 'an elephant in boxers', 0, 'walk', 112),
  peacock: cel('birdbrain', 3, 'a peacock', 1, 'walk', 112),
  plucked: cel('birdbrain', 5, 'a plucked peacock', 1, 'walk', 112),
  costume: cel('pantomime', 0, 'a pantomime horse', 1, 'walk', 118, GRAVY),
  hindMan: cel('pantomime', 1, 'the back half', 1, 'walk', 110),
  foreMan: cel('pantomime', 2, 'the front half', -1, 'walk', 110),
  propeller: cel('pantomime', 5, 'a wrung elephant', 0, 'hop', 160),
  tapeworm: cel('honours', 0, 'a tapeworm queen', 1, 'walk', 116, ICING),
  portraitist: cel('honours', 1, 'a penguin painter', 1, 'walk', 112, INK),
  organist: cel('honours', 5, 'a flamingo organist', -1, 'drive', 150),
  overEasy: cel('specimens', 0, 'a cracked judge', 0, 'hop', 96, YOLK),
  brainJar: cel('specimens', 2, 'a brain in a jar', 0, 'hop', 150, SLIME),
  mutation: cel('specimens', 4, 'a brain-duck-rabbit', 1, 'walk', 108),
  guinea: cel('specimens', 5, 'a guinea-pig professor', 0, 'walk', 110, SLIME),
  timeMachine: cel('laboratory', 0, 'a time machine', 0, 'hop', 150, BRASS),
  astroCow: cel('laboratory', 3, 'a rocket cow', 1, 'walk', 110),
  milkBlob: cel('laboratory', 4, 'a milk blob', 0, 'hop', 104, 0xf4f0e6),
  printer: cel('laboratory', 5, 'an office printer', 0, 'hop', 108, INK),
  lobster: cel('kit-reef', 0, 'King Bidet III', 0, 'hop', 300),
  pearl: cel('kit-reef', 1, 'a clam', 0, 'hop', 104, ECTO),
  siren: cel('kit-reef', 2, 'a pufferfish siren', -1, 'float', 108, ECTO),
  stopper: cel('kit-reef', 3, 'a bath plug', 0, 'hop', 92, OIL),
  plunger: cel('kit-reef', 5, 'a plunger', 0, 'hop', 100),
  turkey: cel('kit-feast', 0, 'the Last Turkey', -1, 'walk', 300, GRAVY),
  pudding: cel('kit-feast', 1, 'a plum pudding', 0, 'hop', 104, GRAVY),
  gravy: cel('kit-feast', 2, 'a rat waiter', 1, 'walk', 110, GRAVY),
  butter: cel('kit-feast', 3, 'a pat of butter', 0, 'hop', 92, YOLK),
  cloche: cel('kit-feast', 4, 'a silver dome', 0, 'hop', 150, GRAVY),
  cranberry: cel('kit-feast', 5, 'an angry jelly', 0, 'hop', 104),
  boar: cel('kit-jurassic', 0, 'Trufflosaurus Rex', -1, 'walk', 300),
  fossil: cel('kit-jurassic', 1, 'a fossil', 0, 'roll', 96, GRAVY),
  hamlet: cel('kit-jurassic', 2, 'a cave pig', -1, 'walk', 110),
  truffle: cel('kit-jurassic', 3, 'a truffle', 0, 'hop', 104, GRAVY),
  volcano: cel('kit-jurassic', 4, 'a small volcano', 0, 'hop', 150, 0xff7a1a),
  eggling: cel('kit-jurassic', 5, 'a hatchling', -1, 'hop', 104, SLIME),
  diva: cel('kit-opera', 0, 'Madame Baa Brava', 0, 'walk', 300),
  bell: cel('kit-opera', 1, 'a hand bell', 0, 'hop', 92, BRASS),
  vibrato: cel('kit-opera', 2, 'a ram conductor', -1, 'walk', 116),
  rose: cel('kit-opera', 3, 'a bouquet of angry roses', 0, 'hop', 100),
  chandelier: cel('kit-opera', 4, 'a chandelier', 0, 'fly', 150, BRASS),
  mask: cel('kit-opera', 5, 'a pair of theatre masks', 0, 'float', 104, BRASS),
  appendix: cel('kit-gut', 0, 'Pope Appendix I', 0, 'hop', 300, ICING),
  germ: cel('kit-gut', 1, 'a germ', 0, 'hop', 104, SLIME),
  friar: cel('kit-gut', 2, 'a worm friar', -1, 'walk', 108, ICING),
  pill: cel('kit-gut', 3, 'a pill', 0, 'roll', 92, ECTO),
  onion: cel('kit-gut', 5, 'a weeping garlic', 0, 'hop', 104, 0xf4f0e6),
  cuckoo: cel('kit-clock', 0, 'the Early Bird', 0, 'fly', 300, BRASS),
  cog: cel('kit-clock', 1, 'a cog', 0, 'roll', 96, BRASS),
  snooze: cel('kit-clock', 2, 'a sleepy owl', 0, 'fly', 108),
  alarm: cel('kit-clock', 3, 'an alarm clock', 0, 'hop', 100, BRASS),
  nest: cel('kit-clock', 4, 'a cuckoo clock', 0, 'hop', 150, BRASS),
  pendulum: cel('kit-clock', 5, 'a pendulum', 0, 'hop', 100, BRASS),
  omelette: cel('kit-solar', 1, 'a startled egg', 0, 'hop', 100, YOLK),
  fryup: cel('kit-solar', 2, 'a full English brain', 0, 'hop', 104),
  rooster: cel('kit-solar', 3, 'a rooster chef', 0, 'walk', 120),
  frankfurter: cel('kit-solar', 4, 'a hot dog horse', 1, 'walk', 104),
  whale: cel('kit-bubbles', 0, 'a whale in a tub', 1, 'drive', 160, ECTO),
  dentures: cel('kit-bubbles', 2, 'winged dentures', -1, 'fly', 92),
  sudsy: cel('kit-bubbles', 4, 'a scrubbing blob', 0, 'hop', 104, ECTO),
  auteur: cel('kit-cinema', 2, 'a walrus director', 1, 'drive', 116),
  slate: cel('kit-cinema', 4, 'a clapperboard', 0, 'hop', 104, OIL),
  tomato: cel('kit-cinema', 5, 'a tomato', 0, 'roll', 80),
  gob: cel('kit-billiards', 0, 'an open mouth', 0, 'hop', 150),
  molar: cel('kit-billiards', 4, 'a terrified molar', 0, 'hop', 100, 0xf4f0e6),
  pilot: cel('kit-saucer', 0, 'a skeleton pilot', -1, 'walk', 110, ECTO),
  bloomers: cel('kit-saucer', 1, 'a pair of bloomers', 0, 'float', 96, ICING),
  saturn: cel('kit-saucer', 2, 'a ringed brain', 0, 'float', 100, SLIME),
  vacant: cel('kit-saucer', 3, 'an empty saucer', 0, 'fly', 100, SLIME),
  slug: cel('kit-saucer', 4, 'an alien slug', 1, 'walk', 108, SLIME),
  beef: cel('kit-saucer', 5, 'a winged steak', 0, 'fly', 100),
  piggy: cel('bank', 0, 'the piggy bank', -1, 'hop', 120, BRASS),
  biggles: cel('flying-pigs', 0, 'the Flying Pig', -1, 'hop', 112, BRASS),
  brunnhilde: cel('flying-pigs', 3, 'Brünnhilde', -1, 'hop', 118, BRASS),
  gutterBall: cel('skill-acts', 0, 'a ball on fire', -1, 'roll', 96, INK),
  pulletPin: cel('skill-acts', 1, 'a chicken pin', 0, 'walk', 96, YOLK),
  braces: cel('skill-acts', 3, 'hot lips', -1, 'hop', 102, ICING),
  frenchie: cel('skill-acts', 4, 'the French tickler', -1, 'hop', 102, ICING),
  // Drawn by a shader; the picture is only what its body is made of.
  sun: solo('carnage/nuclear-cloud', 'the Sun', 0, 'float', 420, 0xffa53a),
  ...TOURISTS,
  ...LOCAL_CAST,
  ...ENCORE_CAST,
  ...ENCORE_ROUNDS,
} as const satisfies Record<string, ActorDef>;

/** Stable key of one cast member. */
export type ActorId = keyof typeof ACTORS;

/** Banks pay on every bounce and break open for the sixth. */
export function isBank(actor: ActorId) {
  return actor === 'piggy' || actor === 'biggles' || actor === 'brunnhilde';
}

/** The definition behind an actor id. */
export function actorDef(actor: ActorId): ActorDef {
  return ACTORS[actor];
}
