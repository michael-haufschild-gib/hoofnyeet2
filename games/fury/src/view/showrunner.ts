import { CLIMATE } from '../content/climate';
import { KNOCKOUT_CUES } from '../content/finish';
import { venueAt } from '../sim/content/venues';
import { billedLead, billRampart, billWave } from './controls/billing';
import { SWITCH_TRICKS } from './controls/calls';
import { laneDepth, laneRise } from './players/runway';
import { mutatorDef, mutatorsAt } from '../sim/gear/mutators';
import { bossAt, overtime, pityCap, plusOneAt } from '../sim/content/realms';
import { KNOCKOUT_TIME } from '../sim/tuning';
import { deedNight } from './headliners/deed';
import { epitaph, pressTicket } from './headliners/epitaph';
import { pityFor } from '../sim/fresh';
import { hatName } from '../sim/gear/rank';
import { gibletsAt, overtimeStory } from '../content/ringside';
import { coinAmount } from '../sim/combat/slay';
import { survivingBosses } from '../sim/combat/blast';
import { oppositionLeft } from '../sim/combat/charge';
import type { FuryEvent, FuryState } from '../sim/types/types';
import { SUN_LAP, SUN_NOTICES } from './arena/doom';
import { stageDeath } from './deaths';
import { stealBench } from './tribunal/stolen';
import { courtCall, seatJudges } from './gear/judges';
import { junkShower } from './gear/loot';
import { stageMend, stageProc } from './gear/procs';
import { streakTitle } from '../content/quips';
import { nuclearOpening, SUPERS } from '../sim/combat/supers';
import { toScreen, type Show } from './show';
import { stageTrick } from './trick-show';
import { stageCommandAward, stageSpecial } from './specials/special-show';

type Of<T extends FuryEvent['type']> = Extract<FuryEvent, { type: T }>;

const GOLD = 0xffe066;
const RED = 0xff5a4a;

function nextOfKin(stop: number) {
  return stop === SUN_LAP
    ? 'WHO ORDERED TWELVE FUCKING WREATHS?'
    : 'THAT ONE WAS STILL WARM';
}

/** The sun's part in the level: it notices, and later it is missed. */
function announceSun(show: Show, stop: number) {
  const again = stop >= SUN_LAP;
  const story = overtimeStory(stop);
  if (stop % SUN_LAP === SUN_NOTICES)
    show.banner.queue({
      cue: 'chapter',
      title:
        story?.notice ??
        (again ? 'ITS BIG BROTHER HAS NOTICED YOU' : 'THE SUN HAS NOTICED YOU'),
      sub: 'IT GETS CLOSER EVERY LEVEL',
      color: again ? 0x9fd8ff : 0xffb020,
      span: 1.7,
    });
  if (again && stop % SUN_LAP === 0)
    show.banner.queue({
      cue: 'chapter',
      title: 'YOU KILLED THE SUN',
      sub: story?.opening ?? nextOfKin(stop),
      color: 0x9fd8ff,
      span: 1.8,
    });
}

/** Says so once, when a run crosses into overtime or is picked up in it. */
function announceOvertime(show: Show, s: FuryState, resumed: boolean) {
  if (!overtime(s.route, s.stop)) return;
  if (!resumed && overtime(s.route, s.stop - 1)) return;
  show.banner.queue({
    cue: 'chapter',
    title: 'OVERTIME',
    sub: 'NOTHING HEALS \u2022 NO SECOND CHANCES \u2022 IT ONLY GETS FASTER',
    color: RED,
    span: 2.4,
  });
}

/**
 * Names the level, then warns about changes. When picking up a whole stack
 * at once the player can read the full list at their own pace in Pause.
 */
export function announceLevel(show: Show, s: FuryState, resumed: boolean) {
  const venue = venueAt(s.route, s.stop);
  show.banner.show({
    cue: 'level',
    title: 'LEVEL ' + (s.stop + 1),
    sub:
      venue.title.toUpperCase() + (venue.level === 16 ? ' • COVID WARD' : ''),
    span: 1.5,
  });
  announceSun(show, s.stop);
  if (gibletsAt(s.stop))
    show.banner.queue({
      cue: 'chapter',
      title: 'THE GIBLETRIX',
      sub: 'THERE IS NO SPOON. ONLY SPLEEN.',
      color: 0x9df783,
      span: 1.6,
    });
  announceOvertime(show, s, resumed);
  const pity = pityFor(s.checkpoint.tries, pityCap(s.route, s.stop));
  if (pity > 0)
    show.banner.queue({
      cue: 'chapter',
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
    cue: 'chapter',
    title: many ? 'MADNESS \u00D7' + worse.length : first.name,
    sub: many ? "PAUSE TO SEE WHAT'S FUCKED" : first.blurb,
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
  const { verdict, rich } = courtCall(s, ev.grade);
  const coins = coinAmount(s, ev.coins);
  if (ev.points) show.hud.purse.add(ev);
  const share = ev.points ? ' +' + ev.points / 1000 + 'K' : '';
  show.banner.queue(
    {
      title: 'RANK ' + ev.grade + share,
      sub:
        verdict.toUpperCase() +
        ' \u2022 ' +
        coins +
        (ev.points ? ' COINS' : ' FOR STYLE'),
      color: RANK_COLORS[ev.grade],
      span: ev.hat === null ? 1.38 : KNOCKOUT_CUES.hat - KNOCKOUT_CUES.rank,
    },
    true,
  );
  show.extras.after(KNOCKOUT_CUES.breakup, () => show.cues.play('clear'));
  show.extras.after(KNOCKOUT_CUES.bell, () => show.cues.play('last-bell'));
  show.extras.after(KNOCKOUT_CUES.crowd, () => {
    show.arena.crowd.rave(3);
    show.cues.play('boss-cheer');
  });
  show.extras.after(KNOCKOUT_TIME, () => {
    seatJudges(show, ev.grade, rich);
    if (ev.grade === 'S') junkShower(show);
  });
  if (ev.hat === null) return;
  show.banner.queue({
    title: 'NEW HAT!',
    sub: hatName(ev.hat),
    color: GOLD,
    span: 0.85,
  });
  show.extras.after(KNOCKOUT_CUES.hat, () => show.cues.play('new-hat'));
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

function onGadget(show: Show, ev: Of<'gadget'>, time: number) {
  if (!show.gizmos.fire(ev, time)) return;
  const near = ev.id === 'beans' || ev.id === 'sheepish';
  const depth = laneDepth(show.stage.layout.span, Math.abs(ev.x));
  const x = near ? ev.side * 70 : ev.x - ev.side * depth;
  const at = toScreen(show.stage.layout, x, -165 - laneRise(depth));
  let cry = GADGET_CRY[ev.id];
  if (ev.frogs) {
    cry = 'FROG LEGS!';
    show.loadout.pop('frog');
  } else if (ev.id === 'fridge' && ev.target !== undefined) cry = 'FISH SLAP!';
  show.popups.show(cry, at.x, at.y, {
    color: 0xb8e986,
    size: 22,
  });
  show.loadout.pop(ev.id);
}

function onRampage(show: Show, ev: Of<'rampage'>) {
  if (!ev.on) {
    const at = toScreen(show.stage.layout, 0, -200);
    show.popups.show('RAMPAGE OVER', at.x, at.y, { color: 0xb0a0a8, size: 22 });
    return;
  }
  show.banner.show({
    move: 'rampage',
    title: 'RAMPAGE!',
    sub: 'KICK TO TRAMPLE \u2022 BOSSES BITE BACK',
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

function verdict(show: Show, s: FuryState) {
  if (deedNight(s)) return 'YOU OWN THE SUN';
  if (show.stolen) return 'APPEAL DENIED';
  if (pressTicket(s)) return 'NOW KISS, YOU BASTARDS.';
  if (billedLead(s) === CLIMATE) return 'EMISSIONS CUT IN HALF';
  return epitaph(
    show.hud.purse.last ?? bossAt(s.route, s.stop).actor,
    plusOneAt(s.route, s.stop)?.actor,
  );
}

function onPhase(show: Show, s: FuryState, ev: Of<'phase'>) {
  if (ev.phase === 'intro') announceLevel(show, s, false);
  else if (ev.phase === 'clear') {
    show.banner.show({
      title: 'YEETED!',
      sub: verdict(show, s),
      ink: show.art.handbill('verdict'),
      span: KNOCKOUT_CUES.rank,
    });
  } else if (ev.phase === 'dead') stageDeath(show, s);
  else if (ev.phase === 'travel') show.cues.play('travel');
}

function onArmed(show: Show, s: FuryState, ev: Of<'armed'>) {
  show.ink.flash(0.3);
  if (s.meter.special) return;
  const weapon = SUPERS.find((entry) => entry.id === ev.weapon);
  show.banner.show({
    title: (weapon?.name ?? 'AUTO') + ' READY',
    sub: oppositionLeft(s)
      ? 'KICK TOWARD AN ENEMY'
      : 'SAVED FOR THE NEXT BASTARD',
    color: 0xff8a2a,
    span: 1.6,
    minor: 'armed',
  });
}

function nuclearVerdict(s: FuryState, ev: Of<'super'>) {
  if (ev.weapon !== 'nuke') return;
  const targets = nuclearOpening(s);
  if (targets === 'both') return 'TWO BIRDS. ONE WAR CRIME.';
  if (targets === 'aim' && survivingBosses(s) === 2)
    return ev.side === -1
      ? 'LEFT NUKED. STILL PISSED.'
      : 'RIGHT NUKED. STILL PISSED.';
  if (targets === 'aim')
    return ev.side === -1
      ? 'LEFT FRIED. RIGHT SINGED.'
      : 'RIGHT FRIED. LEFT SINGED.';
  return undefined;
}

function onSuper(show: Show, s: FuryState, ev: Of<'super'>) {
  // AUTO has its own gauge. Leave the move's last strike clear even after its title fades.
  if (!s.meter.special) {
    const weapon = SUPERS.find((entry) => entry.id === ev.weapon);
    show.banner.show({
      move: 'auto',
      title: weapon?.name ?? 'AUTO',
      sub: nuclearVerdict(s, ev) ?? weapon?.cry,
      color: 0xff8a2a,
      span: 1.5,
    });
  }
  show.supers.fire(ev.weapon, ev.side);
  show.ink.impact(0.06);
  show.ink.lunge(0.06);
  show.stage.shake(0.5);
  show.stage.zoomPunch(0.08);
  show.arena.crowd.rave(5);
  for (const x of show.arena.props.smash(ev.side * 600, 620, ev.side))
    show.gore.spray(x, -50, 0xc9a26a, 10, 0);
  show.cues.play('super-wood');
}

function onPerkTrick(show: Show, ev: FuryEvent, time: number) {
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
    show.halftime.revive(time, show.pony, show.stage.fx);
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
      return billWave(show, s, ev);
    case 'shot':
      return stealBench(show, s, ev.owner);
    case 'rampart':
      return billRampart(show, ev);
    case 'armed':
      return onArmed(show, s, ev);
    case 'special':
      return stageSpecial(show, s, ev);
    case 'switchTricks':
      return show.banner.show(SWITCH_TRICKS);
    case 'footwork':
      return stageCommandAward(show, s, ev);
    case 'super':
      return onSuper(show, s, ev);
    case 'music':
      return show.music.cue(ev.track, ev.rate, ev.zero);
    case 'combo':
      return show.banner.show({
        title: streakTitle(ev.n),
        sub: ev.n + ' COMBO',
        color: GOLD,
        span: 1.2,
        minor: 'streak',
      });
    case 'heal':
      return stageMend(show);
    case 'proc':
      return stageProc(show, ev.perk);
    case 'trick':
      return stageTrick(show, ev, s.step);
    case 'rampage':
      return onRampage(show, ev);
    case 'gadget':
      return onGadget(show, ev, s.time);
    case 'rank':
      return onRank(show, s, ev);
    default:
      return onPerkTrick(show, ev, s.time);
  }
}
