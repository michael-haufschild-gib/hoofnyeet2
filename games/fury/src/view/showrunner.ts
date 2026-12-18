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
import { RIDERS_FROM } from '../sim/chart/riders';
import { hatName } from '../sim/gear/rank';
import { gibletsAt } from '../content/ringside';
import { BOSS_ACTS } from '../sim/content/bosses';
import { coinAmount } from '../sim/combat/slay';
import type { FuryEvent, FuryState } from '../sim/types/types';
import { SUN_LAP, SUN_NOTICES } from './arena/doom';
import { stageDeath } from './deaths';
import { seatJudges } from './gear/judges';
import { junkShower } from './gear/loot';
import { stageMend, stageProc } from './gear/procs';
import { rankVerdict, streakTitle } from '../content/quips';
import { SUPERS } from '../sim/combat/supers';
import { toScreen, type Show } from './show';
import { stageTrick } from './trick-show';
import { stageSpecial } from './specials/special-show';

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
      sub:
        stop === SUN_LAP
          ? 'WHO ORDERED TWELVE FUCKING WREATHS?'
          : 'THAT ONE WAS STILL WARM',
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
  if (gibletsAt(s.stop))
    show.banner.queue({
      title: 'THE GIBLETRIX',
      sub: 'THERE IS NO SPOON. ONLY SPLEEN.',
      color: 0x9df783,
      span: 1.6,
    });
  announceOvertime(show, s, resumed);
  const pity = pityFor(s.checkpoint.tries, pityCap(s.route, s.stop));
  if (pity > 0)
    show.banner.queue({
      title: 'PITY +' + pity,
      sub: 'THE CROWD FEELS SORRY FOR YOU \u2022 TAKE ' + pity + ' MORE',
      color: 0x9fe8ff,
      span: 1.6,
    });
  // A temporary cloak on the first stop of a lap can give way to a different rule.
  const known = resumed ? [] : mutatorsAt(s.seed, s.stop - 1);
  const worse = s.muts.filter((id) => !known.includes(id)).map(mutatorDef);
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

const RANK_COLORS: Record<Of<'rank'>['grade'], number> = {
  S: 0xff4fd8,
  A: GOLD,
  B: 0xffffff,
  C: 0xb0a0a8,
};

function onRank(show: Show, s: FuryState, ev: Of<'rank'>) {
  const verdict = rankVerdict(s, ev.grade);
  const coins = coinAmount(s, ev.coins);
  show.banner.queue({
    title: 'RANK ' + ev.grade,
    sub: verdict.toUpperCase() + ' \u2022 +' + coins + ' \u25CF',
    color: RANK_COLORS[ev.grade],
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
  show.cues.play('new-hat');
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
    sub: 'MOBS ARE MINCE \u2022 BOSSES BITE BACK',
    color: 0xff4fd8,
    span: 1.6,
  });
  show.pony.burst(1.5);
  show.ink.flash(0.5);
  show.ink.impact(0.07);
  show.stage.zoomPunch(0.1);
  show.stage.shake(0.7);
  show.arena.crowd.rave(9);
  show.cues.play('rampage-ignite');
  show.cues.play('rampage-fanfare');
}

function onPhase(show: Show, s: FuryState, ev: Of<'phase'>) {
  if (ev.phase === 'intro') announceLevel(show, s, false);
  else if (ev.phase === 'clear') {
    const solar = sunStop(s.route, s.stop);
    show.banner.show({ ...obituary(s), color: GOLD, span: solar ? 1.8 : 1.3 });
    show.cues.play('clear');
  } else if (ev.phase === 'dead') stageDeath(show, s);
  else if (ev.phase === 'travel') show.cues.play('travel');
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
  if (guest)
    return 'AND ' + guest.name.toUpperCase() + ' IS BACK FROM THE PASTE';
  const act = BOSS_ACTS[bossAt(s.route, s.stop).actor];
  if (act.moves.includes('pair'))
    return 'PERFECT • KICK ITS JUNK BACK IN ITS FACE';
  return 'KICK THE SHOT • THEN KICK THE BASTARD';
}

const SUN_TIP = 'IT CAME DOWN HERE ITSELF \u2022 KICK ITS CHILDREN BACK AT IT';

/** Stops whose first wave explains the tin hats: the first two with any. */
const TIN_SCHOOL = [13, 14];

const TIN_NOTICE = {
  title: 'TIN HATS',
  sub: 'KICK IT OR FIRE A BASTARD THROUGH IT',
  color: 0xbfd8ff,
  span: 2.6,
};

function onWave(show: Show, s: FuryState, ev: Of<'wave'>) {
  if (!ev.boss) {
    if (ev.wave === 0 && s.stop === RIDERS_FROM) {
      show.banner.show({
        title: 'PILE DRIVER',
        sub: 'KICK ON THE GOLD ARROW. FLATTEN THE QUEUE.',
        color: GOLD,
        span: 2.5,
      });
      return;
    }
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
    billing: plusOneAt(s.route, s.stop) ? 2 : 1,
    color: RED,
    span: 2.6,
  });
  show.cues.play('boss-warning');
  show.cues.play('boss-honk');
}

function onArmed(show: Show, ev: Of<'armed'>) {
  const weapon = SUPERS.find((entry) => entry.id === ev.weapon);
  show.banner.show({
    title: (weapon?.name ?? 'AUTO') + ' READY',
    sub: 'TAP A SIDE TO UNLEASH IT',
    color: 0xff8a2a,
    span: 1.6,
    minor: true,
  });
  show.ink.flash(0.3);
}

function onSuper(show: Show, ev: Of<'super'>) {
  const weapon = SUPERS.find((entry) => entry.id === ev.weapon);
  show.banner.show({
    title: weapon?.name ?? 'AUTO',
    sub: weapon?.cry,
    color: 0xff8a2a,
    span: 1.5,
  });
  show.supers.fire(ev.weapon, ev.side);
  show.ink.impact(0.06);
  show.ink.lunge(0.06);
  show.stage.shake(0.5);
  show.stage.zoomPunch(0.08);
  show.arena.crowd.rave(5);
  for (const x of show.arena.props.smash(ev.side * 600, 620, ev.side))
    show.gore.spray(x, -50, 0xc9a26a, 10, 0);
  show.cues.play('super-wood');
  show.cues.play('super-fanfare');
  show.cues.play('super-nuke');
}

function onPerkTrick(show: Show, ev: FuryEvent) {
  const layout = show.stage.layout;
  const above = toScreen(layout, 0, -200);
  if (ev.type === 'beans') {
    show.popups.show('EMERGENCY BEANS', above.x, above.y, {
      color: 0xb8e986,
      size: 26,
    });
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
  } else if (ev.type === 'revive') {
    show.banner.show({
      title: 'CLEAR!',
      sub: 'DEFIBRILLATED',
      color: 0x9fe8ff,
      span: 1.6,
    });
    show.stage.shake(0.8);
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
    case 'special':
      return stageSpecial(show, s, ev);
    case 'super':
      return onSuper(show, ev);
    case 'music':
      return show.music.cue(ev.track, ev.rate, ev.zero);
    case 'combo':
      return show.banner.show({
        title: streakTitle(ev.n),
        sub: ev.n + ' COMBO',
        color: GOLD,
        span: 1.2,
        minor: true,
      });
    case 'heal':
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
      return onRank(show, s, ev);
    default:
      return onPerkTrick(show, ev);
  }
}
