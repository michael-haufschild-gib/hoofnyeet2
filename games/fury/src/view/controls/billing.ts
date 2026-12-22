import { CLIMATE, climateRole } from '../../content/climate';
import { venueAt } from '../../sim/content/venues';
import { HEAVY_FROM } from '../../sim/tuning';
import { TIN_GUARD_FROM } from '../../sim/combat/carry';
import { RIDERS_FROM } from '../../sim/chart/riders';
import type { BossActor } from '../../sim/content/bosses';
import { bossAt, plusOneAt, sunStop, WAVES } from '../../sim/content/realms';
import { recruitAt } from '../../sim/gear/crew';
import { perkName } from '../../sim/gear/perks';
import { perkLevel } from '../../sim/types/perk-ids';
import type { Enemy, FuryEvent, FuryState } from '../../sim/types/types';
import type { FuryCues } from '../../audio/player';
import type { Arena } from '../arena/arena';
import type { FuryArt } from '../art';
import type { Banner } from '../banner';
import type { Loadout } from '../gear/loadout';
import type { FuryStage } from '../stage';
import type { Stunts } from '../stunts';
import type { Card } from './headline';

type BillStage = {
  banner: Banner;
  loadout: Loadout;
  stunts: Stunts;
  arena: Arena;
  art: FuryArt;
  cues: FuryCues;
  stage: FuryStage;
};

type Opening = Extract<FuryEvent, { type: 'wave' }>;

// Gauges carry the names. The centre belongs to the first prop in flight.
const CHALLENGES: Record<BossActor, readonly [string, string]> = {
  baler: ['SCRAMBLE!', 'KICK THE EGG BACK'],
  jaws: ['OPEN WIDE!', 'KICK THE PIE BACK'],
  piano: ['BOO! HISS!', 'RETURN THE TOMATO'],
  officeGoose: ['FINAL WARNING', 'KICK THE STAMP BACK'],
  mothership: ['DAIRY RAID!', 'PUNT THE CHEESE'],
  reaper: ['CATCH, BITCH!', 'KICK THE FLOWERS BACK'],
  lobster: ['PULL THE PLUG!', 'BOOT IT BACK'],
  turkey: ['NO LEFTOVERS!', 'RETURN THE BROCCOLI'],
  boar: ['DOUBLE TROUBLE', 'ONE FOR EACH HOOF'],
  diva: ['DUET FROM HELL', 'RING BOTH BELLS'],
  appendix: ['OPEN UP!', 'KICK THE TOOTH BACK'],
  cuckoo: ['TIME’S UP!', 'KICK IT BACK'],
  sun: ['SOLAR FLARE!', 'KICK ITS KIDS BACK'],
  organCart: ['HEART ATTACK', 'SEND IT BACK'],
  floss: ['HOLY SHIT!', 'SPIT THE TOOTH BACK'],
  popcorn: ['EXTRA BUTTER?', 'PUNT THAT EYEBALL'],
  frostbite: ['COLD FEET!', 'KICK THE TEETH BACK'],
  blender: ['EYES UP!', 'RETURN THE YOLK'],
  toasterBoss: ['BURNT OFFERING', 'BOOT THE TOAST BACK'],
  shitbeard: ['PLUG THE LEAK!', 'KICK IT BACK'],
  maitre: ['NEED A HAND?', 'RETURN THE ARM'],
  widow: ['BACK FROM THE PIT', 'KICK THE FOSSIL BACK'],
  dove: ['CRY ME A RIVER', 'ONE FOR EACH HOOF'],
  rites: ['SEALED WITH PISS', 'RETURN TO SENDER'],
  blueSun: ['IT HAD A BROTHER', 'KICK BOTH EGGS BACK'],
  rent: ['RENT’S DUE!', 'PAY WITH BOTH HOOVES'],
  sugar: ['SUCK IT!', 'KICK THE CANDY BACK'],
  claw: ['YOU WIN!', 'RETURN THE PRIZE'],
  postmaster: ['SPECIAL DELIVERY', 'RETURN TO SENDER'],
  ray: ['HOT STUFF!', 'PUNT THAT YOLK'],
  exorcyst: ['BEGONE!', 'KICK THE SOUL BACK'],
  codfish: ['MOUTH LIKE A SEWER', 'KICK THE SOAP BACK'],
  chef: ['FAMILY RECIPE', 'SEND IT BACK'],
  granny: ['GRAN’S GOT BITE', 'RETURN HER TEETH'],
  forceps: ['PUSH, BRENDA!', 'RING THAT BELL'],
  sphincter: ['TURTLE HEAD!', 'BOOT IT BACK IN'],
  brenda: ['MOTHERCLUCKER!', 'KICK HER KIDS BACK'],
};

const TIN_NOTICE = {
  lesson: 'KICK THE TIN HATS!',
  title: 'TIN HATS',
  sub: 'KICK IT OR FIRE A BASTARD THROUGH IT',
  color: 0xbfd8ff,
  span: 2.6,
};

const LESSONS: Readonly<Partial<Record<number, Card>>> = {
  [RIDERS_FROM]: {
    lesson: 'KICK ON THE GOLD ARROW.',
    title: 'PILE DRIVER',
    sub: 'KICK ON THE GOLD ARROW. FLATTEN THE QUEUE.',
    color: 0xffe066,
    span: 2.5,
  },
  13: TIN_NOTICE,
  14: TIN_NOTICE,
  [HEAVY_FROM]: {
    lesson: '×3? TAP THAT SIDE 3 TIMES!',
    title: 'STACKED TIN!',
    sub: '×3? TAP THAT SIDE 3 TIMES!',
    color: TIN_NOTICE.color,
    span: 2.2,
  },
  [TIN_GUARD_FROM]: {
    lesson: '×2? KICK TWICE!',
    title: 'TIN HATS!',
    sub: '×2? KICK TWICE!',
    color: TIN_NOTICE.color,
    span: 2.6,
  },
};

function announceWave(show: BillStage, s: FuryState, ev: Opening) {
  const retry = s.stop === HEAVY_FROM && s.checkpoint.tries > 0;
  const lesson = ev.wave === 0 && !retry ? LESSONS[s.stop] : undefined;
  if (lesson) return show.banner.show(lesson);
  const hire = ev.wave === 0 ? recruitAt(s.stop) : undefined;
  if (hire) {
    show.loadout.pop(hire);
    show.banner.show({
      lesson:
        hire === 'fridge'
          ? 'KICK TO AIM THE FRIDGE.'
          : 'CLEAN KICKS AIM THE CREW.',
      title: perkName(hire, perkLevel(s.perks, hire)).toUpperCase(),
      sub:
        hire === 'fridge'
          ? 'ON PAYROLL. NAIL A KICK TO AIM IT.'
          : 'CLEAN KICKS AIM THE CREW.',
      color: 0x8ff6d6,
      span: 1.6,
    });
    return;
  }
  const title = 'WAVE ' + (ev.wave + 1) + '/' + WAVES;
  show.banner.show({ title, span: 1.2, minor: true });
}

/** The public title follows the performing role, including on a resumed or reordered route. */
export function billedLead(s: FuryState) {
  const boss = bossAt(s.route, s.stop);
  return climateRole(venueAt(s.route, s.stop).level, boss.actor)
    ? CLIMATE
    : boss;
}

function panDirection(s: FuryState, chef: Enemy) {
  const second = s.enemies.some((e) => e !== chef && e.bout?.kind === 'pan');
  return second ? 'KICK EITHER HANDLE' : 'FLIP THE CHEF';
}

function tactic(s: FuryState, actor: BossActor, shot: string) {
  const first = s.enemies.find((e) => e.kind === 'boss' && e.actor === actor);
  if (!first?.bout || first.ammo) return shot;
  const bout = first.bout;
  switch (bout.kind) {
    case 'box':
      return actor === 'lobster' ? 'KICK THE CLAWS' : 'KICK MID-SWING';
    case 'hatch':
      return 'JAM THE HATCH';
    case 'tower':
      return 'BOOT BOTH LEGS';
    case 'suit':
      return 'KICK THE LIMBS OFF';
    case 'wheel':
      return '3 KICKS TO REVERSE';
    case 'cart':
      return bout.move === 'steal' ? 'KICK THE THIEF' : 'TIP IT IN 2 KICKS';
    case 'pan':
      return panDirection(s, first);
    case 'second':
      return 'KICK MID-SWING';
  }
}

/** The promised target has to be the actual first attack on this bill. */
export function openingChallenge(s: FuryState): readonly [string, string] {
  if (s.rampart) return ['SMASH THE WALL!', 'OR IT FIRES BACK'];
  const lead = billedLead(s);
  if (lead === CLIMATE) return [CLIMATE.name, 'KICK THE SMOG BACK'];
  const [title, shot] = CHALLENGES[lead.actor];
  return [title, tactic(s, lead.actor, shot)];
}

/** The first bill introduces a new hire or rule. The second foreshadows the opening volley. */
export function billWave(show: BillStage, s: FuryState, ev: Opening) {
  if (!ev.boss) return announceWave(show, s, ev);
  show.stunts.liftChorus(s.step);
  const solar = sunStop(s.route, s.stop);
  show.arena.doom.down = solar;
  const [title, sub] = openingChallenge(s);
  show.banner.show({
    title,
    sub,
    billing: plusOneAt(s.route, s.stop) ? 2 : 1,
    ink: show.art.handbill('challenge'),
    color: 0xff5a4a,
    span: 2.6,
  });
  show.cues.play('boss-roll');
}

/** Give the loose steel its own warning before the boss can load it. */
export function billRampart(
  show: BillStage,
  ev: Extract<FuryEvent, { type: 'rampart' }>,
) {
  if (ev.stage === 'spill') {
    show.cues.play('crunch-bones');
    return show.banner.show({
      title: 'INCOMING!',
      color: 0xffb548,
      span: 0.86,
      move: 'warning',
    });
  }
  show.cues.play('train-wreck');
  show.arena.crowd.rave(3);
  show.stage.shake(0.58);
  show.banner.show({
    title: 'SCRAP METAL!',
    color: 0x93fbf3,
    span: 0.86,
    minor: true,
  });
}
