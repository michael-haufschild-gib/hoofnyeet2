import { actorDef } from '../sim/content/roster';
import type { FuryEvent, FuryState } from '../sim/types/types';
import { lootFountain } from './gear/loot';
import type { Exit } from './gore';
import { chainTitle, lastWords, ouch, scolding } from '../content/quips';
import { toScreen, toUnit, type Show } from './show';
import { HEADROOM } from './stage';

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

/** What the crowd calls a run of whiffs. */
const FLAILS = [
  { text: 'WHIFF', color: 0xb0a0a8, size: 22 },
  { text: 'FLAILING', color: 0xffb060, size: 24 },
  { text: 'LEGS TANGLED', color: 0xff5a5a, size: 27 },
] as const;

function onWhiff(show: Show, s: FuryState, ev: Of<'kick'>) {
  show.sound.play('flap', 0.6, 1.25);
  const streak = s.stop > 1 ? Math.min(FLAILS.length, s.pony.whiffs) : 1;
  const call = FLAILS[Math.max(0, streak - 1)] ?? FLAILS[0];
  popAt(show, call.text, ev.side * 70, -150, call.color, call.size);
}

function onKick(show: Show, s: FuryState, ev: Of<'kick'>) {
  show.pads.press(ev.side);
  if (ev.grade === 'whiff') {
    onWhiff(show, s, ev);
    return;
  }
  const perfect = ev.grade === 'perfect';
  if (perfect) show.pony.burst(0.4);
  show.sound.buzz(perfect ? 14 : 8);
  show.stage.zoomPunch(perfect ? 0.03 : 0.012);
  show.sound.play('kick', perfect ? 1 : 0.7, perfect ? 1.12 : 0.92, 2);
}

/** What a perfect kick is called. In the gore rain, now and then: whoa. */
function praise(show: Show) {
  return show.arena.rain.active && show.roll() < 0.14 ? 'WHOA.' : 'PERFECT';
}

function onHit(show: Show, ev: Of<'hit'>) {
  const perfect = ev.grade === 'perfect';
  const where = show.cast.where(ev.uid);
  const top = where ? where.y - where.h * 0.6 : -ev.y - 120;
  popAt(
    show,
    perfect ? praise(show) : 'GOOD',
    ev.x,
    top,
    perfect ? GOLD : 0xffffff,
    perfect ? 30 : 20,
  );
  show.cast.flash(ev.uid);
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

function killSound(show: Show, ev: Of<'kill'>) {
  const pitch = 0.85 + show.roll() * 0.4;
  if (ev.kind === 'boss') {
    show.sound.play('explosion', 1, 0.8, 3);
    show.sound.play('crowd', 0.9, 1, 3);
    show.sound.duck();
    return;
  }
  if (ev.kind === 'tank') show.sound.play('metalcrash', 0.7, pitch);
  else if (ev.kind === 'shot') show.sound.play('rebound', 0.7, pitch);
  else if (ev.kind === 'pinata') show.sound.play('glassbreak', 0.9, pitch);
  else show.sound.play(show.kills % 2 === 0 ? 'splat' : 'squish', 0.8, pitch);
  if (show.roll() < 0.12)
    show.sound.play('sheep', 0.45, 0.9 + show.roll() * 0.5, 0);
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
  show.grade.impact(0.3);
  show.grade.flash(1);
  show.grade.heat(1);
  show.stage.shake(1);
  show.arena.crowd.rave(6);
  show.gore.spray(0, -200, 0xffa53a, 80, 0);
  show.sound.play('nuclear', 1, 0.7, 3);
  show.sound.play('glassbreak', 0.9, 0.6, 3);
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
  const color = ev.chain > 1 ? GOLD : 0xffffff;
  eulogise(show, ev, x, y);
  if (ev.points > 0) popAt(show, '+' + ev.points, x, y - 40, color, 22);
  const callout = chainTitle(ev.chain);
  if (callout)
    show.banner.show({ title: callout, color: GOLD, span: 0.9, minor: true });
  if (ev.kind !== 'boss') return;
  const at = toUnit(show.stage.layout, x, y);
  show.grade.shock(at.x, at.y, 1.4);
  show.grade.flash(0.6);
  show.stage.zoomPunch(0.12);
  show.sound.buzz([40, 30, 40, 30, 160]);
  lootFountain(show, x);
  if (ev.actor === 'sun') supernova(show, at.x, at.y);
}

function onKill(show: Show, ev: Of<'kill'>) {
  show.kills += 1;
  show.pads.splash(ev.side);
  const remains = show.cast.take(ev.uid);
  const blood = bloodFor(ev);
  const x = remains?.x ?? ev.x;
  const y = remains?.y ?? -ev.y - 50;
  announceKill(show, ev, x, y);
  if (ev.cause === 'super' && remains && show.supers.feed(remains)) return;
  const mess = messFor(ev);
  const exit = exitFor(show, ev);
  show.gore.spray(x, y, blood, mess.drops, ev.side);
  show.gore.giblets(x, y, blood, mess.gibs, ev.side);
  show.gore.stain(x, 6 + show.roll() * 20, blood, mess.stain);
  if (remains && exit !== 'pop')
    show.gore.corpse(remains, exit, ev.side, mess.power);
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
    show.sound.play('woodbreak', 0.7, 0.9 + show.roll() * 0.4, 1);
  }
}

function onBlast(show: Show, ev: Of<'blast'>) {
  splinter(show, show.arena.props.smash(ev.x, ev.r + 60, 0));
  show.arena.crowd.cheer(ev.x);
  show.arena.crowd.splash(ev.x, 0x35323d, 0.5);
  show.gore.spray(ev.x, -ev.y, 0xffa53a, 26, 0);
  show.gore.spray(ev.x, -ev.y, 0x35323d, 14, 0);
  const at = toUnit(show.stage.layout, ev.x, -ev.y - 40);
  show.grade.shock(at.x, at.y, 1);
  show.grade.flash(0.25);
  show.stage.shake(0.6);
  show.stage.zoomPunch(0.05);
  show.sound.play('explosion', 1, 0.9 + show.roll() * 0.3, 3);
  show.sound.duck();
  popAt(show, 'BOOM', ev.x, -ev.y - 90, 0xffa53a, 34, 0.4);
}

function onHurt(show: Show, ev: Of<'hurt'>) {
  show.pony.hurt();
  show.arena.crowd.cheer(0);
  show.grade.wound();
  show.stage.shake(0.85);
  show.gore.spray(0, -70, 0xc81e2e, 22, -ev.side);
  show.gore.onSmack(-ev.side * 60, -120, 0xc81e2e);
  show.sound.play('boneclatter', 1, 1, 3);
  show.sound.play('sheep', 0.8, 0.7, 3);
  show.sound.buzz([70, 40, 90]);
  show.sound.duck();
  popAt(show, ouch(show.roll()), 0, -190, RED, 30);
}

function onVip(show: Show, s: FuryState, ev: Of<'vip'>) {
  if (ev.outcome === 'spared') {
    popAt(show, 'SPARED +500', ev.x, -180, 0x8dff9a, 26);
    show.sound.play('ring', 0.8, 1.2);
    return;
  }
  const victim = s.events.find(
    (other) => other.type === 'kill' && other.uid === ev.uid,
  );
  const name = victim?.type === 'kill' ? actorDef(victim.actor).name : 'them';
  show.banner.show({
    title: scolding(name, show.roll()),
    sub: '-500',
    color: RED,
    span: 1.4,
    minor: true,
  });
  show.sound.play('laugh', 0.9, 1, 2);
  show.sound.play('glassbreak', 0.7);
}

function onCoins(show: Show, s: FuryState, ev: Of<'coins'>) {
  popAt(show, '+' + ev.n + ' \u25CF', ev.x, -ev.y - 30, 0xffd75a, 18);
  if (s.time - show.chimed < 0.07) return;
  show.chimed = s.time;
  show.sound.play('coin', 0.5, 1 + Math.min(0.6, ev.n * 0.05), 0);
}

/** Something bounced off a tin hat. A crowd of them rings once. */
function onClang(show: Show, s: FuryState, ev: Of<'clang'>) {
  const where = show.cast.where(ev.uid);
  if (!where || s.time - show.clanged < 0.5) return;
  show.clanged = s.time;
  popAt(show, 'CLANG!', where.x, where.y - where.h * 0.75, 0xbfd8ff, 24);
  show.sound.play('rebound', 0.45, 1.6, 0);
}

function onMisc(show: Show, ev: FuryEvent) {
  if (ev.type === 'flip') {
    show.sound.play('boing', 0.7, 1.1);
    const where = show.cast.where(ev.uid);
    if (where)
      popAt(show, 'NOPE!', where.x, where.y - where.h * 0.6, 0xffffff, 22);
  } else if (ev.type === 'block') {
    popAt(show, 'HELMET!', 0, -180, 0x9fe8ff, 28);
    show.sound.play('rebound', 0.9, 0.8, 2);
    show.stage.shake(0.3);
  } else if (ev.type === 'bonk') show.sound.play('rebound', 0.4, 1.3, 0);
  else if (ev.type === 'shot') show.sound.play('jump', 0.4, 0.9, 0);
  else if (ev.type === 'windup') show.sound.play('warning', 0.6, 1.2, 2);
  else if (ev.type === 'broken')
    popAt(show, ev.n + ' COMBO LOST', 0, -210, 0xb0a0a8, 22);
}

/** Stages one combat event: gore, camera, labels and sound. */
export function directCombat(show: Show, s: FuryState, ev: FuryEvent) {
  switch (ev.type) {
    case 'kick':
      return onKick(show, s, ev);
    case 'hit':
      return onHit(show, ev);
    case 'kill':
      return onKill(show, ev);
    case 'blast':
      return onBlast(show, ev);
    case 'hurt':
      return onHurt(show, ev);
    case 'vip':
      return onVip(show, s, ev);
    case 'coins':
      return onCoins(show, s, ev);
    case 'clang':
      return onClang(show, s, ev);
    default:
      return onMisc(show, ev);
  }
}
