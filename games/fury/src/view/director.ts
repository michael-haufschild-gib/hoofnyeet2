import { laneDepth, laneRise } from './players/runway';
import { actorDef } from '../sim/content/roster';
import { isSolarBoss } from '../sim/content/bosses';
import type { FuryCue } from '../audio/cues';
import type { FuryEvent, FuryState } from '../sim/types/types';
import { lootFountain } from './gear/loot';
import { curtainCall } from './headliners/exit';
import type { Exit, Remains } from './players/fall';
import { chainTitle, lastWords, ouch, scolding } from '../content/quips';
import { toScreen, toUnit, type Show } from './show';
import { HEADROOM } from './stage';
import { specialHit } from './specials/special-show';
import { stageMachinery } from './players/machinery';
import { clink, jackpotShow, prizeFlight } from './players/payoff';

type Of<T extends FuryEvent['type']> = Extract<FuryEvent, { type: T }>;

const GOLD = 0xffe066;
const RED = 0xff5a4a;

function popAt(
  show: Show,
  text: string,
  x: number,
  y: number,
  color: number,
  size = 26,
  hush = 0,
) {
  const layout = show.stage.layout;
  const at = toScreen(layout, x, Math.min(y, -HEADROOM));
  const fit = Math.min(1, Math.max(0.72, layout.zoom / 0.85));
  show.popups.show(text, at.x, at.y, { color, size: size * fit, hush });
}

/** The crowd follows the escalating feud between Buttercup and thin air. */
const FLAILS = [
  'EAT SHIT, AIR!',
  'AIR IS DEAD',
  'AIR HAD KIDS!',
  'OPEN CASKET',
  'EMPTY CASKET',
  'WIND BROKEN',
  'RIP OXYGEN',
  'GHOST FART!',
] as const;

/** Air gets an obituary every two dozen misses. The special always gets the last word. */
export function airObituary(s: FuryState) {
  if (s.meter.special || s.time < s.meter.until || !s.pony.whiffs) return null;
  const misses = s.tally.whiffs - s.checkpoint.tally.whiffs;
  if (misses === 1) return 'WHIFF!';
  if (misses % 24 !== 12) return null;
  return FLAILS[Math.floor(misses / 24) % FLAILS.length] ?? null;
}

function onWhiff(show: Show, s: FuryState, ev: Of<'kick'>) {
  show.cues.play('whiff');
  const call = airObituary(s);
  if (call) popAt(show, call, ev.side * 176, -165, 0xffd599, 23, 0.75);
}

function onKick(show: Show, s: FuryState, ev: Of<'kick' | 'super'>) {
  show.pony.kick(s, ev);
  show.pads.press(ev.side);
  if (ev.type === 'super') return;
  show.cast.blows.expect(ev);
  if (ev.grade === 'whiff') {
    onWhiff(show, s, ev);
    return;
  }
  const perfect = ev.grade === 'perfect';
  if (perfect) show.pony.burst(0.4);
  show.stage.zoomPunch(perfect ? 0.03 : 0.012);
  show.cues.play(perfect ? 'kick-perfect' : 'kick-good');
}

/** What a perfect kick is called. In the gore rain, now and then: whoa. */
function praise(show: Show) {
  return show.arena.rain.active && show.roll() < 0.14 ? 'WHOA.' : 'PERFECT';
}

function onHit(show: Show, s: FuryState, ev: Of<'hit'>) {
  show.cast.contact(show.pony, s, ev);
  const perfect = ev.grade === 'perfect';
  const where = show.cast.where(ev.uid);
  const top = where ? where.y - where.h * 0.6 : -ev.y - 120;
  const move = ev.source === 'special' && s.meter.special;
  if (ev.kind === 'pinata') {
    show.stage.shake(perfect ? 0.16 : 0.1);
    return;
  }
  if (move) popAt(show, specialHit(show, move, ev), ev.x, top, GOLD, 27, 0.15);
  else if (perfect) popAt(show, praise(show), ev.x, top, GOLD, 30);
  else popAt(show, 'GOOD', ev.x, top, 0xffffff, 20);
  show.stage.shake(perfect ? 0.2 : 0.1);
  if (perfect) show.arena.crowd.cheer(ev.x);
}

const POPS: readonly Of<'kill'>['cause'][] = ['blast', 'perk', 'gas'];

/** Gas turns its victims the colour of the gas. */
function bloodFor(ev: Of<'kill'>) {
  return ev.cause === 'gas' ? 0x9aa05a : actorDef(ev.actor).blood;
}

function exitFor(show: Show, ev: Of<'kill'>): Exit {
  if (POPS.includes(ev.cause)) return 'pop';
  if (ev.kind === 'boss' || (ev.chain >= 3 && ev.chain % 3 === 0))
    return 'lens';
  if (ev.cause === 'kick' && ev.grade === 'perfect') return 'drive';
  return show.kills % 9 === 0 ? 'lens' : 'fling';
}

/** The sound of a kill, by what died. */
function killCue(show: Show, ev: Of<'kill'>): FuryCue {
  if (ev.kind === 'tank') return 'kill-tank';
  if (ev.kind === 'shot') return 'kill-shot';
  return show.kills % 2 === 0 ? 'kill-splat' : 'kill-squish';
}

/** A kill's sound; now and then a sheep has its say. */
function killSound(show: Show, ev: Of<'kill'>) {
  const draw = show.roll();
  if (ev.kind === 'boss') {
    show.cues.play('boss-boom');
    show.cues.play('boss-cheer');
    return;
  }
  show.cues.play(killCue(show, ev), draw);
  if (show.roll() < 0.12) show.cues.play('kill-bleat', show.roll());
}

/** How much mess a death makes, by how heavy the victim was. */
const MESS = {
  heavy: { drops: 34, gibs: 6, stain: 1.4, shake: 0.7, power: 0.8 },
  perfect: { drops: 16, gibs: 2, stain: 0.8, shake: 0.1, power: 1 },
  good: { drops: 9, gibs: 1, stain: 0.8, shake: 0.1, power: 1 },
} as const;

function messFor(ev: Of<'kill'>) {
  if (ev.kind === 'boss' || ev.kind === 'tank') return MESS.heavy;
  return MESS[ev.grade];
}

/** The sun goes out: the picture burns through and the sky turns to ink. */
function supernova(show: Show, x: number, y: number) {
  const lodger = '/arcade/lodger-' + Math.floor(show.roll() * 4) + '.webp';
  show.rupture.fire(show.art.get(lodger), x, y);
  show.ink.impact(0.3);
  show.ink.flash(1);
  show.ink.heat(1);
  show.stage.shake(1);
  show.arena.crowd.rave(6);
  show.gore.spray(0, -200, 0xffa53a, 80, 0);
  show.cues.play('nova-boom');
  show.cues.play('nova-glass');
}

/** Now and then somebody kicked off the stage gets a last word in. */
function eulogise(show: Show, ev: Of<'kill'>, x: number, y: number) {
  if (ev.cause !== 'kick' || ev.kind === 'boss' || show.roll() > 0.055) return;
  const layout = show.stage.layout;
  const at = toScreen(layout, x, Math.min(y - 70, -HEADROOM - 40));
  show.popups.show(lastWords(show.roll()), at.x, at.y, {
    color: 0xe6dcea,
    size: 17,
    span: 1.5,
  });
}

function announceKill(show: Show, ev: Of<'kill'>, x: number, y: number) {
  eulogise(show, ev, x, y);
  show.popups.award(ev);
  const callout = chainTitle(ev.chain);
  if (callout)
    show.banner.show({ title: callout, color: GOLD, span: 0.9, minor: true });
  if (ev.kind !== 'boss') return;
  const at = toUnit(show.stage.layout, x, y);
  show.ink.shock(at.x, at.y, 1.4);
  show.ink.flash(0.6);
  show.stage.zoomPunch(0.12);
  lootFountain(show, x);
  if (isSolarBoss(ev.actor)) supernova(show, at.x, at.y);
}

function dispatchBody(
  show: Show,
  ev: Of<'kill'>,
  exit: Exit,
  caught: Remains | null,
  time: number,
) {
  show.cast.blows.after(ev.uid, () => {
    if (ev.kind === 'boss') return curtainCall(show, ev, time);
    const remains = caught ?? show.cast.take(ev.uid, exit !== 'pop');
    if (remains && exit !== 'pop')
      show.gore.corpse(remains, exit, ev.side, messFor(ev).power);
  });
}

function onKill(show: Show, ev: Of<'kill'>, time: number) {
  if (ev.kind === 'vip') scold(show, ev);
  show.kills += 1;
  if (ev.kind === 'pinata')
    return show.cast.blows.after(ev.uid, () => prizeFlight(show, ev));
  show.pads.splash(ev.side);
  const spot = show.cast.blows.point(ev.uid) ?? show.cast.where(ev.uid);
  const blood = bloodFor(ev);
  const x = spot?.x ?? ev.x;
  const y = spot?.y ?? -ev.y - 50;
  announceKill(show, ev, x, y);
  const caught =
    ev.cause === 'super' && ev.kind !== 'boss'
      ? show.cast.take(ev.uid, true)
      : null;
  if (caught && show.supers.feed(caught)) return;
  const mess = messFor(ev);
  const exit = exitFor(show, ev);
  show.gore.spray(x, y, blood, mess.drops, ev.side);
  show.gore.giblets(x, y, blood, mess.gibs, ev.side);
  show.gore.stain(x, 6 + show.roll() * 20, blood, mess.stain);
  dispatchBody(show, ev, exit, caught, time);
  wreckTrackside(show, ev, x, exit);
  show.arena.tag(x, 8 + show.roll() * 16);
  show.stage.shake(mess.shake + ev.chain * 0.06);
  killSound(show, ev);
}

/** Flying bodies take fans out of the stand and clutter off the track. */
function wreckTrackside(show: Show, ev: Of<'kill'>, x: number, exit: Exit) {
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
  splinter(show, show.arena.props.smash(x + ev.side * 150, 190, ev.side));
}

function splinter(show: Show, spots: number[]) {
  for (const x of spots) {
    show.gore.spray(x, -50, 0xc9a26a, 10, 0);
    show.cues.play('splinter', show.roll());
  }
}

function onBlast(show: Show, ev: Of<'blast'>) {
  const depth = laneDepth(show.stage.layout.span, Math.abs(ev.x));
  const x = ev.x - Math.sign(ev.x) * depth;
  const y = -ev.y - laneRise(depth);
  splinter(show, show.arena.props.smash(x, ev.r + 60, 0));
  show.arena.crowd.cheer(x);
  show.arena.crowd.splash(x, 0x35323d, 0.5);
  show.gore.spray(x, y, 0xffa53a, 26, 0);
  show.gore.spray(x, y, 0x35323d, 14, 0);
  const at = toUnit(show.stage.layout, x, y - 40);
  show.ink.shock(at.x, at.y, 1);
  show.ink.flash(0.25);
  show.stage.shake(0.6);
  show.stage.zoomPunch(0.05);
  show.cues.play('blast', show.roll());
  popAt(show, 'BOOM', x, y - 90, 0xffa53a, 34, 0.4);
}

function onHurt(show: Show, s: FuryState, ev: Of<'hurt'>) {
  show.cast.contact(show.pony, s, ev);
  show.pony.hurt(s, ev);
  show.arena.crowd.cheer(0);
  show.ink.wound();
  show.stage.shake(0.85);
  const impact = show.cast.blows.point(ev.uid);
  show.gore.spray(impact?.x ?? 0, impact?.y ?? -70, 0xc81e2e, 22, -ev.side);
  show.gore.onSmack(-ev.side * 60, -120, 0xc81e2e);
  show.cues.play('hurt');
  show.cues.play('hurt-bleat');
  popAt(show, ouch(show.roll()), 0, -190, RED, 30);
}

/** The kill carries the name even after the Runner has drained the tick. */
function scold(show: Show, ev: Of<'kill'>) {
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

/** A chime that climbs with the coins: a few, a handful, a jackpot. */
function coinCue(n: number): FuryCue {
  if (n < 4) return 'coins-few';
  return n < 9 ? 'coins-some' : 'coins-many';
}

function onCoins(show: Show, s: FuryState, ev: Of<'coins'>) {
  show.popups.award(ev);
  if (s.time - show.chimed < 0.07) return;
  show.chimed = s.time;
  show.cues.play(coinCue(ev.n));
}

/** Something bounced off a tin hat. A crowd of them rings once. */
function onClang(show: Show, s: FuryState, ev: Of<'clang'>) {
  if (ev.shell) {
    show.banner.show({
      title: 'HARD BOILED!',
      sub: 'ONE LAST KICK. SCRAMBLE THE BASTARD.',
      color: GOLD,
      span: 1.25,
    });
    show.clanged = s.time;
    show.cues.play('clang');
    return;
  }
  const where = show.cast.where(ev.uid);
  if (!where || s.time - show.clanged < 0.5) return;
  show.clanged = s.time;
  popAt(show, 'CLANG!', where.x, where.y - where.h * 0.75, 0xbfd8ff, 24);
  show.cues.play('clang');
}

function onMisc(show: Show, ev: FuryEvent) {
  if (ev.type === 'bonk' && ev.guarded === 'saved')
    return popAt(show, 'ASS SAVED!', ev.side * 82, -177, GOLD, 25);
  if (ev.type === 'flip') {
    if (ev.coins !== undefined) return clink(show, ev.uid);
    const where = show.cast.where(ev.uid);
    if (where)
      popAt(show, 'NOPE!', where.x, where.y - where.h * 0.6, 0xffffff, 22);
  } else if (ev.type === 'block') {
    popAt(show, 'HELMET!', 0, -180, 0x9fe8ff, 28);
    show.stage.shake(0.3);
  } else if (ev.type === 'broken')
    popAt(show, ev.n + ' COMBO LOST', 0, -210, 0xb0a0a8, 22);
}

/** Stages one combat event: gore, camera, labels and the sounds the event alone does not decide (FURY_CUES.on has the rest). */
export function directCombat(show: Show, s: FuryState, ev: FuryEvent) {
  switch (ev.type) {
    case 'kick':
    case 'super':
      return onKick(show, s, ev);
    case 'hit':
      return onHit(show, s, ev);
    case 'shot':
      show.cast.fire(s, ev.owner, ev.uid);
      return show.cast.enter(s, ev.uid, show.stage.layout.span);
    case 'bonk':
    case 'block':
      show.cast.contact(show.pony, s, ev);
      return onMisc(show, ev);
    case 'kill':
      return onKill(show, ev, s.time);
    case 'scatter':
      show.popups.award(ev);
      if (ev.clean && ev.count >= 3)
        popAt(show, 'FLOCK OFF!', ev.x, -ev.y - 230, 0xff86db, 27);
      return show.cast.scatter(ev, s.time);
    case 'blast':
      return onBlast(show, ev);
    case 'hurt':
      return onHurt(show, s, ev);
    case 'vip':
      if (ev.outcome === 'spared') {
        popAt(show, 'SPARED +500', ev.x, -180, 0x8dff9a, 26);
        show.cues.play('spared');
      }
      return;
    case 'coins':
      return onCoins(show, s, ev);
    case 'stage':
      return stageMachinery(show, s, ev);
    case 'jackpot':
      return jackpotShow(show, ev);
    case 'clang':
      return onClang(show, s, ev);
    default:
      return onMisc(show, ev);
  }
}
