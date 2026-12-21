import { OPENING_MARKS as MARK } from '../rigs/headliners/marks';
import type { AheadCue } from '../../../../packages/audio/src/index';
import { STEP } from '../sim/tuning';
import type { ActorId } from '../sim/content/roster';
import type { PitchShape } from '../sim/types/lob';
import type { FuryEvent } from '../sim/types/types';
import { fieldSound, sfx, type FurySfx } from './sfx';

const LOAD: Partial<Record<ActorId, FurySfx>> = {
  panicEgg: 'hay-sneeze',
  cake: 'bone-pop',
  tomato: 'blood-bag',
  stamp: 'stamp',
  wedge: 'udder-zap',
  bouquet: 'paper-kiss',
  stopper: 'suck-it',
  fossil: 'bent-axle',
  bell: 'bum-bells',
  molar: 'tooth-plink',
  cog: 'bell-hammer',
  sun: 'gore-ignite',
};

const FLIGHT: Record<PitchShape, FurySfx> = {
  roll: 'beat-box',
  sling: 'tissue-stretch',
  glide: 'udder-zap',
  ricochet: 'boing',
  pop: 'gore-ignite',
  plunge: 'sickle',
};

/** The recording that telegraphs this projectile, shared by the cue and its load window. */
export function tossSound(actor: ActorId, flight?: PitchShape) {
  return flight ? FLIGHT[flight] : (LOAD[actor] ?? 'jump');
}

type Shot = Extract<FuryEvent, { type: 'shot' }>;

/** The first twelve bosses announce what left the barrel. In later duets
 * the flight itself is the tell, even for two rounds from the same gun. */
export const BOSS_TOSS = fieldSound<Shot>(
  (ev, s) => {
    const owner = s.enemies.find((e) => e.uid === ev.owner);
    if (owner?.kind !== 'boss') return 'jump';
    const shot = s.enemies.find((e) => e.uid === ev.uid);
    if (shot?.path.type !== 'lob') return 'jump';
    return tossSound(shot.actor, shot.path.flight);
  },
  0.48,
  [0.94, 1.08],
  2,
  { max: 2 },
);

// Only the clincher carries the impact. The material gets its own sound.
function breakup(sound: FurySfx, gain: number, rate: number) {
  return sfx(sound, gain, rate, 3, { max: 1 });
}

/** The cast's entrances, reversals and final breakups. */
export const OVERTURE_CUES = {
  'boss-pop': breakup('fury-detonate', 1, 1),
  'jaw-pop': breakup('jaw-snap', 0.88, 1.09),
  'ice-pop': breakup('glassbreak', 0.83, 1.82),
  'grill-pop': breakup('gore-ignite', 0.85, 1.35),
  'hoof-three': sfx('gumboot', 0.68, 0.8, 2),
  'hoof-two': sfx('gumboot', 0.68, 1, 2),
  'hoof-one': sfx('gumboot', 0.68, 1.25, 2),
  'paper-kiss': sfx('paper-kiss', 0.84, 1.07, 2),
  'jaw-snap': sfx('jaw-snap', 0.88, 0.94, 2),
  'key-crash': sfx('key-crash', 0.81, 1.02, 2),
  sickle: sfx('sickle', 0.89, 0.98, 2),
  'udder-zap': sfx('udder-zap', 0.8, 1.06, 2),
  'suck-it': sfx('suck-it', 0.72, 1.06, 2),
  'bowl-brush': sfx('bowl-brush', 0.7, 1.09, 2),
  'bell-hammer': sfx('bell-hammer', 0.91, 1.06, 2),
  'pan-seared': sfx('pan-seared', 0.74, 0.96, 2),
  unminced: sfx('unminced', 0.89, 1, 2),
  'royal-flush': sfx('royal-flush', 0.85, 1.13, 2),
  'gobble-shot': sfx('gobble-shot', 0.72, 1.08, 2),
  'truffle-snort': sfx('truffle-snort', 0.8, 1.14, 2),
  'bleat-diva': sfx('bleat-diva', 0.84, 1.2, 2),
  'holy-shit': sfx('holy-shit', 0.7, 1.24, 2),
  'bum-bells': sfx('bum-bells', 0.74, 1.04, 2),
  'sunny-side': sfx('sunny-side', 0.82, 1.07, 2),
  'last-crack': sfx('last-crack', 0.94, 1.2, 2),
  'catch-link': sfx('splat', 0.84, 0.87, 2),
  'leg-it': sfx('sausage-march', 0.84, 1.35, 2),
  pucker: sfx('tissue-stretch', 0.63, 0.93, 2),
  'pie-bomb': sfx('explosion', 0.73, 1.15, 2),
  mincer: sfx('wringer', 0.7, 1.3, 2),
  'sweet-tooth': sfx('tooth-plink', 0.8, 1.05, 2),
  'crunch-bones': sfx('boneclatter', 0.76, 1.25, 2),
  'order-up': sfx('teethchomp', 0.87, 1.04, 2),
  broiler: sfx('gore-ignite', 0.76, 1.15, 2),
  'organ-pump': sfx('organ-windup', 0.66, 1.15, 2),
  receipt: sfx('receipt-rip', 0.8, 1.2, 2),
};

/** Each cue falls on a fraction of the three-beat entrance, across all tempos. */
export const ENTRANCE_SOUNDS = {
  baler: [
    [0.095, 'chipper'],
    [0.23, 'sheep-bleat'],
    [MARK.baler.firstBite, 'chipper-squish'],
    [MARK.baler.secondBite, 'chipper-wet'],
  ],
  jaws: [
    [0.34, 'pucker'],
    [MARK.jaws.bite, 'jaw-snap'],
  ],
  piano: [[MARK.piano.hammer, 'key-crash']],
  officeGoose: [
    [0.28, 'receipt'],
    [MARK.officeGoose.slam, 'gavel'],
  ],
  mothership: [[MARK.mothership.pull, 'udder-zap']],
  reaper: [
    [MARK.reaper.slice, 'sickle'],
    [0.705, 'proc-ghostly'],
  ],
  lobster: [
    [MARK.lobster.flush, 'royal-flush'],
    [MARK.lobster.pop, 'chipper-squish'],
  ],
  turkey: [
    [MARK.turkey.tug, 'gobble-shot'],
    [MARK.turkey.gulp, 'suck-it'],
  ],
  boar: [
    [0.32, 'truffle-snort'],
    [MARK.boar.sneeze, 'crunch-bones'],
  ],
  diva: [
    [0.3, 'bleat-diva'],
    [MARK.diva.peel, 'reaped-shave'],
  ],
  appendix: [
    [0.3, 'bowl-brush'],
    [MARK.appendix.flush, 'holy-shit'],
  ],
  cuckoo: [
    [MARK.cuckoo.first, 'bell-hammer'],
    [MARK.cuckoo.second, 'bell-hammer'],
  ],
  sun: [
    [0.311, 'last-crack'],
    [MARK.sun.crack, 'sunny-side'],
  ],
  organCart: [
    [0.3, 'organ-pump'],
    [MARK.organCart.mince, 'chipper-wet'],
  ],
  floss: [
    [0.3, 'reaped-shave'],
    [MARK.floss.drill, 'sweet-tooth'],
  ],
  popcorn: [
    [MARK.popcorn.sip, 'vortex-suck'],
    [MARK.popcorn.wig, 'sun-bone'],
  ],
  frostbite: [
    [0.29, 'goose-honk'],
    [MARK.frostbite.slice, 'crunch-bones'],
  ],
  blender: [
    [0.31, 'mincer'],
    [MARK.blender.crack, 'zap'],
  ],
  toasterBoss: [
    [0.426, 'bell-hammer'],
    [MARK.toasterBoss.leg, 'pan-seared'],
  ],
  shitbeard: [
    [0.32, 'proc-salvage'],
    [MARK.shitbeard.wheel, 'pie-bomb'],
  ],
  maitre: [[MARK.maitre.bite, 'order-up']],
  widow: [[MARK.widow.grill, 'broiler']],
  dove: [
    [0.418, 'proc-flush'],
    [MARK.dove.sheet, 'proc-ghostly'],
  ],
  rites: [
    [MARK.rites.leg, 'crunch-bones'],
    [MARK.rites.stamp, 'gavel'],
  ],
  blueSun: [
    [MARK.blueSun.shell, 'last-crack'],
    [MARK.blueSun.eye, 'encore-glass'],
  ],
  rent: [[MARK.rent.tooth, 'sweet-tooth']],
  sugar: [
    [0.31, 'mincer'],
    [MARK.sugar.stick, 'sheep-bleat'],
  ],
  claw: [[MARK.claw.talon, 'chipper-land']],
  postmaster: [
    [0.31, 'receipt'],
    [MARK.postmaster.parcel, 'paper-kiss'],
  ],
  ray: [[MARK.ray.feather, 'laser-burn']],
  exorcyst: [
    [MARK.exorcyst.halo, 'suck-it'],
    [0.611, 'sweet-tooth'],
  ],
  codfish: [[MARK.codfish.guppy, 'chipper-wet']],
  chef: [[MARK.chef.yolk, 'pan-seared']],
  granny: [[MARK.granny.glove, 'jaw-snap']],
  forceps: [
    [MARK.forceps.shin, 'crunch-bones'],
    [0.634, 'bum-bells'],
  ],
  sphincter: [
    [0.335, 'pucker'],
    [MARK.sphincter.cherry, 'pie-bomb'],
  ],
  brenda: [
    [MARK.brenda.leg, 'chipper-squish'],
    [MARK.brenda.stamp, 'gavel'],
  ],
} as const;

const AGAIN = ['hoof-three', 'hoof-two', 'hoof-one', 'last-bell'] as const;

/** Put the stamps and bell on the host's audio clock, including across pauses. */
export function cueGo(goTick: number, fromS: number, toS: number) {
  const due: AheadCue<(typeof AGAIN)[number]>[] = [];
  const hz = Math.round(1 / STEP);
  for (const [i, cue] of AGAIN.entries()) {
    const atS = (goTick - (AGAIN.length - 1 - i) * hz) / hz;
    if (atS > fromS && atS <= toS) due.push({ cue, atS, key: `again:${cue}` });
  }
  return due;
}
