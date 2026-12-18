import { mutatorDef, mutatorsAt } from '../sim/gear/mutators';
import {
  bossAt,
  overtime,
  pityCap,
  plusOneAt,
  realmAt,
  realmName,
  sunStop,
  WAVES,
} from '../sim/content/realms';
import { pityFor } from '../sim/fresh';
import { hatName } from '../sim/gear/rank';
import { visionAt, visionDef } from '../sim/gear/visions';
import { bossStyle, type BossStyle } from '../sim/combat/scripts';
import type { FuryEvent, FuryState } from '../sim/types/types';
import { SUN_LAP, SUN_NOTICES } from './arena/doom';
import { stageDeath } from './deaths';
import { seatJudges } from './gear/judges';
import { junkShower } from './gear/loot';
import { stageMend, stageProc } from './gear/procs';
import { streakTitle } from '../content/quips';
import { SUPERS } from '../sim/combat/supers';
import { toScreen, type Show } from './show';
import { stageTrick } from './trick-show';

type Of<T extends FuryEvent['type']> = Extract<FuryEvent, { type: T }>;

const GOLD = 0xffe066;
const RED = 0xff5a4a;

/** The sun's part in the level: it notices, and later it is missed. */
function announceSun(show: Show, stop: number) {
  const again = stop >= SUN_LAP;
  if (stop % SUN_LAP === SUN_NOTICES)
    show.banner.queue({
      title: again
        ? 'ITS BIG BROTHER HAS NOTICED YOU'
        : 'THE SUN HAS NOTICED YOU',
      sub: 'IT GETS CLOSER EVERY LEVEL',
      color: again ? 0x9fd8ff : 0xffb020,
      span: 1.7,
    });
  if (again && stop % SUN_LAP === 0)
    show.banner.queue({
      title: 'YOU KILLED THE SUN',
      sub: 'IT IS NIGHT NOW \u2022 YOUR FAULT',
      color: 0x9fd8ff,
      span: 1.8,
    });
}

/** Says so once, when a run crosses into overtime or is picked up in it. */
function announceOvertime(show: Show, s: FuryState, resumed: boolean) {
  if (!overtime(s.route, s.stop)) return;
  if (!resumed && overtime(s.route, s.stop - 1)) return;
  show.banner.queue({
    title: 'OVERTIME',
    sub: 'NOTHING HEALS \u2022 NO SECOND CHANCES \u2022 IT ONLY GETS FASTER',
    color: RED,
    span: 2.4,
  });
}

/**
 * Names the level, then warns about what has got worse. A run picked up
 * part-way (`resumed`) is told about everything in force, not just the newest.
 */
export function announceLevel(show: Show, s: FuryState, resumed: boolean) {
  const realm = realmAt(s.route, s.stop);
  show.banner.show({
    title: 'LEVEL ' + (s.stop + 1),
    sub: realmName(realm.id).toUpperCase(),
    span: 1.5,
  });
  announceSun(show, s.stop);
  const vision = visionAt(s.seed, s.stop, s.muts.includes('dark'));
  if (vision) {
    const { name, blurb } = visionDef(vision);
    show.banner.queue({ title: name, sub: blurb, color: 0xd9a6ff, span: 1.6 });
  }
  announceOvertime(show, s, resumed);
  const pity = pityFor(s.checkpoint.tries, pityCap(s.route, s.stop));
  if (pity > 0)
    show.banner.queue({
      title: 'PITY +' + pity,
      sub: 'THE CROWD FEELS SORRY FOR YOU \u2022 TAKE ' + pity + ' MORE',
      color: 0x9fe8ff,
      span: 1.6,
    });
  const known = resumed ? 0 : mutatorsAt(s.seed, s.stop - 1).length;
  const worse = s.muts.slice(known).map(mutatorDef);
  const [first] = worse;
  if (!first) return;
  const many = worse.length > 1;
  show.banner.queue({
    title: many ? 'MADNESS \u00D7' + worse.length : first.name,
    sub: many ? worse.map((entry) => entry.name).join(' \u2022 ') : first.blurb,
    color: 0xb8e986,
    span: 1.7,
  });
}

const RANKS: Record<Of<'rank'>['grade'], { sub: string; color: number }> = {
  S: { sub: 'FLAWLESS. DISGUSTING.', color: 0xff4fd8 },
  A: { sub: 'STYLISH VIOLENCE', color: GOLD },
  B: { sub: 'MESSY, BUT IT WORKED', color: 0xffffff },
  C: { sub: 'YOU SURVIVED. BARELY.', color: 0xb0a0a8 },
};

function onRank(show: Show, ev: Of<'rank'>) {
  const rank = RANKS[ev.grade];
  show.banner.queue({
    title: 'RANK ' + ev.grade,
    sub: rank.sub + ' \u2022 +' + ev.coins + ' \u25CF',
    color: rank.color,
    span: 1.4,
  });
  seatJudges(show, ev.grade);
  if (ev.grade === 'S') {
    show.arena.crowd.rave(3);
    junkShower(show);
  }
  if (ev.hat === null) return;
  show.banner.queue({
    title: 'NEW HAT!',
    sub: hatName(ev.hat),
    color: GOLD,
    span: 1.5,
  });
  show.sound.play('upgrade', 0.9, 1, 2);
}

const GADGET_CRY: Record<Of<'gadget'>['id'], string> = {
  beans: 'PFFFRT',
  sheepish: 'BAA!',
  cod: 'BONK',
  coil: 'BZZT',
  honk: 'HONK!',
  fridge: 'INCOMING',
  frog: 'RIBBIT',
};

function onGadget(show: Show, ev: Of<'gadget'>) {
  const near = ev.id === 'beans' || ev.id === 'sheepish';
  const at = toScreen(show.stage.layout, near ? ev.side * 70 : ev.x, -165);
  show.popups.show(GADGET_CRY[ev.id], at.x, at.y, {
    color: 0xb8e986,
    size: 22,
  });
  show.gizmos.fire(ev);
  show.loadout.pop(ev.id);
}

function onRampage(show: Show, ev: Of<'rampage'>) {
  if (!ev.on) {
    const at = toScreen(show.stage.layout, 0, -200);
    show.popups.show('RAMPAGE OVER', at.x, at.y, { color: 0xb0a0a8, size: 22 });
    return;
  }
  show.banner.show({
    title: 'RAMPAGE!',
    sub: 'YOU EARNED IT \u2022 NOTHING CAN TOUCH YOU',
    color: 0xff4fd8,
    span: 1.6,
  });
  show.pony.burst(1.5);
  show.grade.flash(0.5);
  show.grade.impact(0.07);
  show.stage.zoomPunch(0.1);
  show.stage.shake(0.7);
  show.arena.crowd.rave(9);
  show.sound.play('gore-ignite', 1, 1, 3);
  show.sound.play('fanfare', 0.9, 1.25, 3);
}

function onPhase(show: Show, s: FuryState, ev: Of<'phase'>) {
  if (ev.phase === 'intro') announceLevel(show, s, false);
  else if (ev.phase === 'clear') {
    const solar = sunStop(s.route, s.stop);
    show.banner.show({ ...obituary(s), color: GOLD, span: solar ? 1.8 : 1.3 });
    show.sound.play('win', 0.9, 1, 3);
  } else if (ev.phase === 'dead') stageDeath(show, s);
  else if (ev.phase === 'travel') show.sound.play('wind', 0.8, 1, 2);
}

/** What the banner says about whoever has just been yeeted. */
function obituary(s: FuryState) {
  if (sunStop(s.route, s.stop))
    return { title: 'YOU YEETED THE SUN', sub: 'IT HAD A FAMILY' };
  if (plusOneAt(s.route, s.stop))
    return {
      title: 'BOTH BOSSES YEETED!',
      sub: 'ONE FUNERAL \u2022 BRING A MOP',
    };
  const name = bossAt(s.route, s.stop).name.toUpperCase();
  return { title: 'BOSS YEETED!', sub: name + ' IS PASTE' };
}

/** The line under a boss's name as it arrives. */
function bossTip(s: FuryState) {
  if (sunStop(s.route, s.stop)) return SUN_TIP;
  const guest = plusOneAt(s.route, s.stop);
  if (!guest) return BOSS_TIPS[bossStyle(s.stop)];
  return 'AND ' + guest.name.toUpperCase() + ' IS BACK FROM THE PASTE';
}

const BOSS_TIPS: Record<BossStyle, string> = {
  brute: 'BOSS \u2022 KICK IT WHEN IT LUNGES',
  pitcher: 'BOSS \u2022 KICK ITS JUNK BACK IN ITS FACE',
  acrobat: 'BOSS \u2022 IT WILL NOT STAY ON ONE SIDE',
};

const SUN_TIP = 'IT CAME DOWN HERE ITSELF \u2022 KICK ITS CHILDREN BACK AT IT';

/** Stops whose first wave explains the tin hats: the first two with any. */
const TIN_SCHOOL = [13, 14];

const TIN_NOTICE = {
  title: 'TIN HATS',
  sub: 'BLAST-PROOF \u2022 MACHINE-PROOF \u2022 NOT HOOF-PROOF',
  color: 0xbfd8ff,
  span: 2.6,
};

function onWave(show: Show, s: FuryState, ev: Of<'wave'>) {
  if (!ev.boss) {
    const title = 'WAVE ' + (ev.wave + 1) + '/' + WAVES;
    const school = ev.wave === 0 && TIN_SCHOOL.includes(s.stop);
    show.banner.show(school ? TIN_NOTICE : { title, span: 1.2, minor: true });
    return;
  }
  const solar = sunStop(s.route, s.stop);
  show.arena.doom.down = solar;
  show.banner.show({
    title: bossAt(s.route, s.stop).name.toUpperCase(),
    sub: bossTip(s),
    color: RED,
    span: 2.6,
  });
  show.sound.play('warning', 0.9, 0.8, 3);
  show.sound.play('honk', 0.7, 0.7, 2);
}

function onArmed(show: Show, ev: Of<'armed'>) {
  const weapon = SUPERS.find((entry) => entry.id === ev.weapon);
  show.banner.show({
    title: (weapon?.name ?? 'SUPER') + ' READY',
    sub: 'TAP A SIDE TO UNLEASH IT',
    color: 0xff8a2a,
    span: 1.6,
    minor: true,
  });
  show.sound.play('upgrade', 0.9, 0.8, 3);
  show.grade.flash(0.3);
}

function onSuper(show: Show, ev: Of<'super'>) {
  const weapon = SUPERS.find((entry) => entry.id === ev.weapon);
  show.banner.show({
    title: weapon?.name ?? 'SUPER',
    sub: weapon?.cry,
    color: 0xff8a2a,
    span: 1.5,
  });
  show.supers.fire(ev.weapon, ev.side);
  show.sound.buzz([30, 20, 30, 20, 220]);
  show.grade.impact(0.06);
  show.grade.lunge(0.06);
  show.stage.shake(0.5);
  show.stage.zoomPunch(0.08);
  show.arena.crowd.rave(5);
  for (const x of show.arena.props.smash(ev.side * 600, 620, ev.side))
    show.gore.spray(x, -50, 0xc9a26a, 10, 0);
  show.sound.play('woodbreak', 0.9, 0.8, 2);
  show.sound.play('fanfare', 0.9, 1.1, 3);
  show.sound.play('nuclear', 0.5, 1.4, 2);
}

function onPerkTrick(show: Show, ev: FuryEvent) {
  const layout = show.stage.layout;
  const above = toScreen(layout, 0, -200);
  if (ev.type === 'beans') {
    show.popups.show('EMERGENCY BEANS', above.x, above.y, {
      color: 0xb8e986,
      size: 26,
    });
    show.sound.play('squish', 1, 0.55, 2);
    show.gore.spray(0, -40, 0x9aa05a, 18, 0);
  } else if (ev.type === 'bees') {
    const where = show.cast.where(ev.uid);
    const at = toScreen(layout, where?.x ?? ev.side * 200, where?.y ?? -100);
    show.popups.show('BZZZT', at.x, at.y, { color: GOLD, size: 24 });
  } else if (ev.type === 'piano') {
    show.banner.show({
      title: 'PIANO LESSON',
      color: GOLD,
      span: 0.9,
      minor: true,
    });
    show.sound.play('piano', 1, 1, 3);
  } else if (ev.type === 'revive') {
    show.banner.show({
      title: 'CLEAR!',
      sub: 'DEFIBRILLATED',
      color: 0x9fe8ff,
      span: 1.6,
    });
    show.stage.shake(0.8);
    show.sound.play('nuclear', 0.6, 1.6, 3);
  }
}

/** Stages one event about the run's structure: phases, waves, perks, music. */
export function directShow(show: Show, s: FuryState, ev: FuryEvent) {
  switch (ev.type) {
    case 'phase':
      return onPhase(show, s, ev);
    case 'wave':
      return onWave(show, s, ev);
    case 'armed':
      return onArmed(show, ev);
    case 'super':
      return onSuper(show, ev);
    case 'music':
      return show.sound.cue(ev.track, ev.rate, ev.zero);
    case 'combo':
      show.sound.play('crowd', 0.6, 1, 1);
      return show.banner.show({
        title: streakTitle(ev.n),
        sub: ev.n + ' COMBO',
        color: GOLD,
        span: 1.2,
        minor: true,
      });
    case 'heal':
      show.sound.play('upgrade', 0.3, 1.5, 0);
      return stageMend(show);
    case 'proc':
      return stageProc(show, ev.perk);
    case 'trick':
      return stageTrick(show, ev);
    case 'rampage':
      return onRampage(show, ev);
    case 'gadget':
      return onGadget(show, ev);
    case 'rank':
      return onRank(show, ev);
    case 'perk':
      return show.sound.play('equip', 0.9, 1, 2);
    default:
      return onPerkTrick(show, ev);
  }
}
