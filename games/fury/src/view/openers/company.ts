import type { Container } from 'pixi.js';
import type { BossActor } from '../../sim/content/bosses';
import type { FuryArt } from '../art';
import type { HeadlinerPlan } from '../../rigs/headliners/joints';
import { SWEET_TOOTH } from '../../rigs/headliners/jawbreaker';
import { PIANOMANCER } from '../../rigs/headliners/piano';
import { BARRISTER } from '../../rigs/headliners/judge';
import { MOTHERSHIP } from '../../rigs/headliners/saucer';
import { LIFE_GUARD } from '../../rigs/headliners/lifeguard';
import { BIDET } from '../../rigs/headliners/bidet';
import { ROAST } from '../../rigs/headliners/turkey';
import { TUSKS } from '../../rigs/headliners/truffle';
import { SINGER } from '../../rigs/headliners/diva';
import { BISHOP } from '../../rigs/headliners/pontiff';
import { ALARM } from '../../rigs/headliners/bird';
import { BREAKFAST } from '../../rigs/headliners/breakfast';
import { MATINEE } from '../../rigs/matinee/acts';
import { MIDNIGHT } from '../../rigs/midnight/index';

import { chopShop, rabbitSolo, smallClaims } from './first/recital';
import { wholeMilk, tillDeath, royalFlush } from './first/honeymoon';
import { longLunch, fossilFuel, highNote } from './first/banquet';
import { AlarmFace } from './first/alarm';
import { lastRites, snooze, shortOrder } from './first/morning';
import {
  intestinalBlockage,
  poachedChef,
  scrambledPassenger,
  trayJaw,
} from './second/buffet';
import { drillSergeant, lastKiss, organMinced, thinIce } from './second/midway';
import {
  eggInMourning,
  pressureWashed,
  pulledPork,
  sealedWill,
} from './second/wake';
import { lockedOut, candyFloss } from './third/debt';
import { consolationPrize, postageDue } from './third/parcel';
import { cookedGoose, poachedSoul } from './third/spirits';
import { fingerFood, familyRecipe } from './third/kitchen';
import { snapOnSmile, brassSection } from './third/bite';
import { cherryBomb, bloodMoney } from './third/hatch';

type Overture = (
  rig: Container,
  art: FuryArt,
) => {
  update(progress: number, time: number): void;
};

const OPENINGS: Readonly<Record<Exclude<BossActor, 'baler'>, Overture>> = {
  jaws: chopShop,
  piano: rabbitSolo,
  officeGoose: smallClaims,
  mothership: wholeMilk,
  reaper: tillDeath,
  lobster: royalFlush,
  turkey: longLunch,
  boar: fossilFuel,
  diva: highNote,
  appendix: lastRites,
  cuckoo: snooze,
  sun: shortOrder,
  organCart: organMinced,
  floss: drillSergeant,
  popcorn: lastKiss,
  frostbite: thinIce,
  blender: scrambledPassenger,
  toasterBoss: poachedChef,
  shitbeard: intestinalBlockage,
  maitre: trayJaw,
  widow: pulledPork,
  dove: pressureWashed,
  rites: sealedWill,
  blueSun: eggInMourning,
  rent: lockedOut,
  sugar: candyFloss,
  claw: consolationPrize,
  postmaster: postageDue,
  ray: cookedGoose,
  exorcyst: poachedSoul,
  codfish: fingerFood,
  chef: familyRecipe,
  granny: snapOnSmile,
  forceps: brassSection,
  sphincter: cherryBomb,
  brenda: bloodMoney,
};

const PLANS: Readonly<Record<Exclude<BossActor, 'baler'>, HeadlinerPlan>> = {
  jaws: SWEET_TOOTH,
  piano: PIANOMANCER,
  officeGoose: BARRISTER,
  mothership: MOTHERSHIP,
  reaper: LIFE_GUARD,
  lobster: BIDET,
  turkey: ROAST,
  boar: TUSKS,
  diva: SINGER,
  appendix: BISHOP,
  cuckoo: ALARM,
  sun: BREAKFAST,
  ...MATINEE,
  ...MIDNIGHT,
};

/** Every booked boss comes with an articulated rig and an opening gag. */
export const ROAD_CAST = {
  plans: PLANS,
  entrances: OPENINGS,
  climate: candyFloss,
  AlarmFace,
};
