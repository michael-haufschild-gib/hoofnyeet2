import type { Container } from 'pixi.js';
import type { BossActor } from '../../sim/content/bosses';
import type { FuryArt } from '../art';
import { Grinder } from './grinder';
import { chopShop, rabbitSolo, smallClaims } from './first/recital';
import { wholeMilk, tillDeath, royalFlush } from './first/honeymoon';
import { longLunch, fossilFuel, highNote } from './first/banquet';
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

/** Host or guest, a headliner carries the same victim on every tour. */
export function openingAct(
  actor: BossActor,
  rig: Container,
  art: FuryArt,
  smog: boolean,
) {
  if (smog) return candyFloss(rig, art, true);
  return actor === 'baler' ? new Grinder(rig, art) : OPENINGS[actor](rig, art);
}
