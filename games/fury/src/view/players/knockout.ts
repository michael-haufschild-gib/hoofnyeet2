import { KNOCKOUT_CUES } from '../../content/finish';
import { actorDef } from '../../sim/content/roster';
import { isSolarBoss } from '../../sim/content/bosses';
import type { FuryCue } from '../../audio/cues';
import type { FuryEvent, FuryState, Missile } from '../../sim/types/types';
import { lootFountain } from '../gear/loot';
import { pressLane, PRESS_Y } from '../headliners/press';
import { pressTicket } from '../headliners/epitaph';
import { curtainCall, crushPair, cueRupture } from '../headliners/exit';
import { sendItBack } from '../headliners/counter';
import { returnSupper } from '../banquet/serving';
import type { OrganAct } from '../offal/burst';
import type { Exit, Remains } from './fall';
import { chainTitle, lastWords, scolding } from '../../content/quips';
import { toScreen, toUnit, type Show } from '../show';
import { HEADROOM } from '../stage';
import { burstPitch } from './intercept';
import { prizeFlight } from './payoff';
import { departingDrive } from '../riders/outfield';
import { HECKLERS } from './soapbox';
type Knockout = Extract<FuryEvent, { type: 'kill' }>;
const GOLD = 0xffe066;
const RED = 0xff5a4a;
const POPS: readonly Knockout['cause'][] = ['blast', 'perk', 'gas'];

/** Gas turns its victims the colour of the gas. */
function bloodFor(ev: Knockout) {
  return ev.cause === 'gas' ? 0x9aa05a : actorDef(ev.actor).blood;
}

function exitFor(show: Show, ev: Knockout): Exit {
  if (POPS.includes(ev.cause)) return 'pop';
  if (ev.actor === 'skeleton' && ev.cause === 'kick' && ev.grade === 'perfect')
    return 'drive';
  if (ev.kind === 'boss' || (ev.chain >= 3 && ev.chain % 3 === 0))
    return 'lens';
  if (ev.cause === 'kick' && ev.grade === 'perfect') return 'drive';
  return show.kills % 9 === 0 ? 'lens' : 'fling';
}

/** The sound of a kill, by what died. */
function killCue(show: Show, ev: Knockout): FuryCue {
  const sound = HECKLERS[ev.actor]?.sound;
  if (sound) return sound;
  if (ev.kind === 'tank') return 'kill-tank';
  if (ev.kind === 'shot')
    return ev.actor === 'bouquet' ? 'kill-bouquet' : 'kill-shot';
  return show.kills % 2 === 0 ? 'kill-splat' : 'kill-squish';
}

/** A kill's sound; now and then a sheep has its say. */
function killSound(show: Show, ev: Knockout) {
  const draw = show.roll();
  if (ev.kind === 'boss') return show.cues.play('boss-boom');
  show.cues.play(killCue(show, ev), draw);
  if (show.roll() < 0.12) show.cues.play('kill-bleat', show.roll());
}

/** How much mess a death makes, by how heavy the victim was. */
const MESS = {
  heavy: { drops: 34, gibs: 6, stain: 1.4, shake: 0.7, power: 0.8 },
  perfect: { drops: 16, gibs: 2, stain: 0.8, shake: 0.1, power: 1 },
  good: { drops: 9, gibs: 1, stain: 0.8, shake: 0.1, power: 1 },
} as const;

function messFor(ev: Knockout) {
  if (ev.kind === 'boss' || ev.kind === 'tank') return MESS.heavy;
  return MESS[ev.grade];
}

/** The sun goes out: the picture burns through and the sky turns to ink. */
function supernova(show: Show, x: number, y: number) {
  const at = toUnit(show.stage.layout, x, y);
  show.rupture.fire(show.art, show.roll(), at.x, at.y);
  show.ink.impact(0.3);
  show.ink.flash(1);
  show.ink.heat(1);
  show.stage.shake(1);
  show.arena.crowd.rave(6);
  show.gore.spray(x, y, 0xffa53a, 80, 0);
  show.cues.play('nova-boom');
  show.cues.play('nova-glass');
}

/** Now and then somebody kicked off the stage gets a last word in. */
function eulogise(show: Show, ev: Knockout, x: number, y: number) {
  if (ev.cause !== 'kick' || ev.kind === 'boss') return;
  const reply = HECKLERS[ev.actor] && show.cast.soapbox.retort(ev.uid);
  if (!reply && show.roll() > 0.055) return;
  const layout = show.stage.layout;
  const at = toScreen(layout, x, Math.min(y - 70, -HEADROOM - 40));
  show.popups.show(reply ?? lastWords(show.roll()), at.x, at.y, {
    color: reply ? 0xfff4ca : 0xe6dcea,
    size: 17,
    span: 1.5,
  });
}

function announceKill(show: Show, ev: Knockout, x: number, y: number) {
  eulogise(show, ev, x, y);
  show.popups.award(ev);
  const callout = chainTitle(ev.chain, ev.cause);
  if (callout)
    show.banner.show({
      title: callout,
      color: GOLD,
      span: 0.9,
      minor: 'streak',
    });
  if (ev.kind !== 'boss') return;
  const at = toUnit(show.stage.layout, x, y);
  show.ink.shock(at.x, at.y, 1.4);
  show.ink.flash(0.6);
  show.stage.zoomPunch(0.12);
  if (isSolarBoss(ev.actor)) supernova(show, x, y);
}

/** The winning blow gets a clear frame before the prize money and the front row react. */
function finishBout(
  show: Show,
  ev: Knockout,
  s: FuryState,
  x: number,
  y: number,
) {
  const time = s.time;
  const crush = ev.duel?.stage === 'clash' && pressTicket(s);
  const first = crush
    ? show.stage.closeUp(0, PRESS_Y, s.stop, pressLane(s))
    : show.stage.closeUp(x, y, s.stop);
  const blood = bloodFor(ev);
  const impact = () => {
    show.stage.shake(0.55);
    show.gore.spray(x, y, blood, 11, ev.side);
    if (first) show.cues.play('boss-crack');
  };
  let tillX = x;
  let tillY = y;
  if (first) {
    cueRupture(show, ev, s);
    const drop = () => lootFountain(show, tillX, tillY);
    show.extras.after(KNOCKOUT_CUES.coin, drop);
  }
  const delayed = ev.cause === 'return' ? impact : undefined;
  if (!delayed) impact();
  const shatter = (bx: number, by: number) => {
    const at = toUnit(show.stage.layout, bx, by);
    show.ink.shock(at.x, at.y, 1.05);
    show.gore.spray(bx, by, blood, 36, ev.side);
    show.gore.giblets(bx, by, blood, 7, ev.side);
    show.gore.stain(bx, 12, blood, 1.4);
    show.arena.crowd.splash(bx, blood, 0.8);
    if (isSolarBoss(ev.actor)) supernova(show, bx, by);
    tillX = bx;
    tillY = by;
  };
  if (crush) {
    show.press.catch(show, ev, delayed);
    return show.extras.after(KNOCKOUT_CUES.breakup, () => {
      crushPair(show);
      shatter(0, PRESS_Y);
    });
  }
  show.cast.blows.after(ev.uid, () => {
    delayed?.();
    curtainCall(show, ev, time, shatter);
  });
}

/** The matching hit on the shooter follows the kill in this same tick. */
function deflect(show: Show, ev: Knockout, s: FuryState) {
  if (s.phase !== 'clear') {
    show.popups.award(ev);
    // A round that rammed the guard already has its own rebound on the bonk.
    const cue = killCue(show, ev);
    const draw = show.roll();
    if (cue !== 'kill-shot' || !show.cast.blows.held(ev.uid, 'ram'))
      show.cues.play(cue, draw);
  }
  show.cast.blows.after(ev.uid, () => throwBack(show, ev));
}

function throwBack(show: Show, ev: Knockout) {
  const target = show.cast.counters.target(ev.uid);
  const body = show.cast.take(ev.uid, true);
  if (!body) return target?.land();
  if (target) return sendItBack(show, body, target, ev.side);
  const { player, recipient } = body;
  if (!recipient) return launchBody(show, ev, body, 'fling', null);
  if (recipient.actor === 'turkey' && player)
    return returnSupper(show, player.view, recipient.view, ev.side);
  sendItBack(show, body, recipient, ev.side);
}

/** Preserve the ticket, scramble and camera gags on a direct hit. */
function flingBody(
  show: Show,
  ev: Knockout,
  remains: Remains,
  exit: Exit,
  drive?: Missile,
) {
  const flight = drive && exit === 'fling' ? 'drive' : exit;
  const body = show.gore.corpse(remains, flight, ev.side, messFor(ev).power);
  if (drive && flight === 'drive') body.drive = drive;
  if (ev.actor === 'skeleton' && exit === 'drive') {
    body.spin = ev.side * 0.73;
    show.cues.play('bone-kebab');
  }
  show.front.follow(ev.uid, body);
}

function launchBody(
  show: Show,
  ev: Knockout,
  remains: Remains,
  exit: Exit,
  spill: OrganAct | null,
  drive?: Missile,
) {
  if (show.front.carry(ev.uid, remains)) {
    if (spill && ev.cause === 'special') show.cues.play(spill(remains).cue);
    return;
  }
  if (spill) {
    const { cue, slug } = spill(remains);
    remains.player?.view.destroy({ children: true });
    show.cues.play(cue);
    if (slug)
      show.front.follow(ev.uid, show.gore.corpse(slug, 'drive', ev.side, 1));
    return;
  }
  const rocket = show.cast.dive?.eject(ev, remains, exit);
  if (rocket) return show.front.follow(ev.uid, rocket);
  flingBody(show, ev, remains, exit, drive);
}

function pop(show: Show, ev: Knockout, time: number) {
  if (
    ev.cause === 'perk' &&
    show.halftime.eject(time, ev.uid, ev.side, show.cast)
  )
    return;
  show.cast.take(ev.uid);
}

function dispatchBody(
  show: Show,
  ev: Knockout,
  exit: Exit,
  caught: Remains | null,
  s: FuryState,
  x: number,
) {
  const time = s.time;
  const spill = show.gore.offal.book(show, s, ev, x);
  const drive = departingDrive(s, ev);
  show.cast.blows.after(ev.uid, () => {
    if (exit === 'pop') return pop(show, ev, time);
    const remains = caught ?? show.cast.take(ev.uid, true);
    if (remains) launchBody(show, ev, remains, exit, spill, drive);
  });
}

/** Resolve contact before any puppet transfers to a drive or flies offstage. */
export function stageKnockout(show: Show, ev: Knockout, s: FuryState) {
  // The full finishing volley shares one payout, even when an escort falls first.
  if (s.phase === 'clear') show.hud.purse.add(ev);
  if (ev.kind === 'vip') scold(show, ev);
  show.kills += 1;
  if (ev.kind === 'pinata')
    return show.cast.blows.after(ev.uid, () => prizeFlight(show, ev));
  show.pads.splash(ev.side);
  const spot = show.cast.blows.point(ev.uid) ?? show.cast.where(ev.uid);
  const x = spot?.x ?? ev.x;
  const y = spot?.y ?? -ev.y - 50;
  if (ev.kind === 'boss') return bossKill(show, ev, s, x, y);
  if (ev.cause === 'perk' && s.phase === 'clear') return sweepCorner(show, ev);
  ordinaryKill(show, ev, s, x, y);
}

function bossKill(
  show: Show,
  ev: Knockout,
  s: FuryState,
  x: number,
  y: number,
) {
  if (ev.duel?.stage === 'rail' && pressTicket(s)) {
    if (s.phase === 'clear') return show.press.catch(show, ev);
    show.popups.award(ev);
    return show.press.catch(show, ev, () => {
      show.stage.shake(0.35);
      show.gore.spray(x, y, bloodFor(ev), 14, ev.side);
      show.cues.play('glove-boing');
    });
  }
  if (s.phase === 'clear') return finishBout(show, ev, s, x, y);
  const time = s.time;
  show.cast.blows.after(ev.uid, () => {
    announceKill(show, ev, x, y);
    splatter(show, ev, x, y);
    curtainCall(show, ev, time);
    wreckTrackside(show, ev, x, 'lens');
    killSound(show, ev);
  });
}

/** Once the bell goes, send the losing corner flying out of the way. */
function sweepCorner(show: Show, ev: Knockout) {
  const remains = show.cast.take(ev.uid, true);
  if (remains) show.gore.corpse(remains, 'fling', ev.side, 1.32);
}

function ordinaryKill(
  show: Show,
  ev: Knockout,
  s: FuryState,
  x: number,
  y: number,
) {
  // Rampage also tramples stray shots. Only a struck round has a contact pose.
  if (
    ev.kind === 'shot' &&
    ev.grade === 'perfect' &&
    show.cast.blows.held(ev.uid)
  )
    return deflect(show, ev, s);
  if (s.phase !== 'clear') announceKill(show, ev, x, y);
  if (burstPitch(show, ev, s)) return killSound(show, ev);
  const carried = show.cast.blows.carried.delete(ev.uid);
  const caught = ev.cause === 'super' ? show.cast.take(ev.uid, true) : null;
  if (caught && show.supers.feed(caught, s, ev.uid, ev.x)) return;
  const exit = carried ? 'pop' : exitFor(show, ev);
  splatter(show, ev, x, y);
  if (carried) show.cast.take(ev.uid);
  else dispatchBody(show, ev, exit, caught, s, x);
  wreckTrackside(show, ev, x, exit);
  killSound(show, ev);
}

function splatter(show: Show, ev: Knockout, x: number, y: number) {
  const mess = messFor(ev);
  const blood = bloodFor(ev);
  show.gore.spray(x, y, blood, mess.drops, ev.side);
  show.gore.giblets(x, y, blood, mess.gibs, ev.side);
  show.gore.stain(x, 6 + show.roll() * 20, blood, mess.stain);
  show.arena.tag(x, 8 + show.roll() * 16);
  show.stage.shake(mess.shake + ev.chain * 0.06);
}

/** Flying bodies take fans out of the stand and clutter off the track. */
function wreckTrackside(show: Show, ev: Knockout, x: number, exit: Exit) {
  const blood = actorDef(ev.actor).blood;
  show.arena.crowd.splash(x, blood, ev.kind === 'boss' ? 0.8 : 0.22);
  if (exit === 'fling')
    show.arena.knockLater(
      x + ev.side * (170 + show.roll() * 300),
      ev.side,
      0.22,
    );
  if (exit !== 'drive') return;
  show.arena.radar.clock(ev.side, ev.chain);
  stageSplinters(show, show.arena.props.smash(x + ev.side * 150, 190, ev.side));
}

/** Fragments and foley come from the props the blast or line drive actually broke. */
export function stageSplinters(show: Show, spots: number[]) {
  for (const x of spots) {
    show.gore.spray(x, -50, 0xc9a26a, 10, 0);
    show.cues.play('splinter', show.roll());
  }
}

/** The kill carries the name even after the Runner has drained the tick. */
function scold(show: Show, ev: Knockout) {
  show.banner.show({
    title: scolding(actorDef(ev.actor).name, show.roll()),
    sub: '-500',
    color: RED,
    span: 1.4,
    minor: true,
  });
  show.cues.play('scold-laugh');
  show.cues.play('scold-glass');
}
