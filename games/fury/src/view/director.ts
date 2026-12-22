import { pianoLesson } from './supers/piano-rain';
import { stageKnockout, stageSplinters } from './players/knockout';
import { laneDepth, laneRise } from './players/runway';
import { sunStop } from '../sim/content/realms';
import type { PopupStyle } from './popups';
import type { FuryCue } from '../audio/cues';
import type { FuryEvent, FuryState } from '../sim/types/types';
import { ouch } from '../content/quips';
import { toScreen, toUnit, type Show } from './show';
import { HEADROOM } from './stage';
import { specialHit } from './specials/special-show';
import { stageMachinery } from './players/machinery';
import { clink, jackpotShow } from './players/payoff';

type Of<T extends FuryEvent['type']> = Extract<FuryEvent, { type: T }>;

const GOLD = 0xffe066;
const RED = 0xff5a4a;
const INPUT = { grade: true };
const AIR = { hush: 0.75 };
const SPECIAL = { hush: 0.15 };
const BOOM = { hush: 0.4 };

function popAt(
  show: Show,
  text: string,
  x: number,
  y: number,
  color: number,
  size = 26,
  reply?: Pick<PopupStyle, 'grade' | 'hush'>,
) {
  const layout = show.stage.layout;
  const at = toScreen(layout, x, Math.min(y, -HEADROOM));
  const fit = Math.min(1, Math.max(0.72, layout.zoom / 0.85));
  show.popups.show(text, at.x, at.y, { color, size: size * fit, ...reply });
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
  if (call) popAt(show, call, ev.side * 176, -165, 0xffd599, 23, AIR);
}

// A helper can excuse the same empty swing. Only a clang on this hoof gets the tin note.
function hoofNote(ev: Of<'kick'>, volley?: readonly FuryEvent[]): FuryCue {
  if (ev.grade === 'perfect') return 'kick-perfect';
  if (
    ev.d === 0 &&
    volley?.some((e) => e.type === 'clang' && e.side === ev.side)
  )
    return 'parry';
  return 'kick-good';
}

function onKick(
  show: Show,
  s: FuryState,
  ev: Of<'kick' | 'super'>,
  volley?: readonly FuryEvent[],
) {
  if (show.pony.kick(s, ev)) show.arena.crowd.cheer(0);
  show.pads.press(ev.side);
  if (ev.type === 'super' || (s.phase === 'clear' && ev.d === 0)) return;
  show.cast.blows.expect(ev);
  if (ev.grade === 'whiff') {
    onWhiff(show, s, ev);
    return;
  }
  const perfect = ev.grade === 'perfect';
  if (perfect) show.pony.burst(0.4);
  show.stage.zoomPunch(perfect ? 0.03 : 0.012);
  show.cues.play(hoofNote(ev, volley));
}

/** What a perfect kick is called. In the gore rain, now and then: whoa. */
function praise(show: Show) {
  return show.arena.rain.active && show.roll() < 0.14 ? 'WHOA.' : 'PERFECT';
}

function onBowled(show: Show, s: FuryState, ev: Of<'bowled'>) {
  show.cast.contact(
    show.pony,
    s,
    show.supers.crush(s, ev) ? { ...ev, bale: true } : ev,
  );
  show.cues.play(driveNote(ev.chain));
}

function onHit(show: Show, s: FuryState, ev: Of<'hit'>) {
  // The blade cuts straight through a fresh round. A bounce here would play the hit twice.
  if (
    !ev.footwork &&
    ev.kind === 'shot' &&
    ev.source === 'special' &&
    ev.grade === 'good' &&
    show.cast.atMuzzle(ev.uid, s.step)
  )
    return;
  show.cast.contact(show.pony, s, ev);
  // The projectile has its own contact burst. One grade belongs on the shoe.
  if (ev.returned !== undefined || ev.footwork) return;
  const perfect = ev.grade === 'perfect';
  if (ev.kind === 'pinata') {
    show.stage.shake(perfect ? 0.16 : 0.1);
    return;
  }
  if (s.phase === 'clear') return;
  const x = labelHit(show, s, ev);
  show.stage.shake(perfect ? 0.2 : 0.1);
  if (perfect) show.arena.crowd.cheer(x);
}

/** Scatter the prop and print the verdict at the contact on the curved lane. */
function labelHit(show: Show, s: FuryState, ev: Of<'hit'>) {
  const top = show.cast.callout(ev.uid) ?? -ev.y - 120;
  const move = ev.source === 'special' && s.meter.special;
  const point = show.cast.blows.point(ev.uid);
  const x = point?.x ?? ev.x;
  if (move) {
    const cry = specialHit(show, move, ev.side, x, point?.y ?? -ev.y - 56);
    popAt(show, cry, x, top, GOLD, 27, SPECIAL);
  } else if (ev.kind === 'shot' && ev.grade === 'perfect')
    popAt(
      show,
      praise(show),
      ev.side * 62,
      Math.min(top, -269),
      GOLD,
      27,
      INPUT,
    );
  else if (ev.grade === 'perfect')
    popAt(show, praise(show), x, top, GOLD, 30, INPUT);
  else popAt(show, 'GOOD', x, top, 0xffffff, 20, INPUT);
  return x;
}

function onBlast(
  show: Show,
  s: FuryState,
  ev: Of<'blast'>,
  volley?: readonly FuryEvent[],
) {
  const depth = laneDepth(show.stage.layout.span, Math.abs(ev.x));
  const x = ev.x - Math.sign(ev.x) * depth;
  const floor = -laneRise(depth);
  const y = floor - ev.y;
  stageSplinters(show, show.arena.props.smash(x, ev.r + 60, 0));
  show.arena.crowd.cheer(x);
  show.arena.crowd.splash(x, 0x35323d, 0.5);
  show.gore.spray(x, y, 0xffa53a, 26, 0);
  show.gore.spray(x, y, 0x35323d, 14, 0);
  const at = toUnit(show.stage.layout, x, y - 40);
  show.ink.shock(at.x, at.y, 1);
  show.ink.flash(0.25);
  show.stage.shake(0.6);
  show.stage.zoomPunch(0.05);
  // Only the first blast belongs to the upright. A chained bomb or an echo can hit the very same spot.
  if (
    s.mods.pianoEvery > 0 &&
    volley?.[volley.indexOf(ev) - 1]?.type === 'piano'
  ) {
    if (s.phase !== 'clear')
      pianoLesson(show.extras, show.art, x, floor, show.roll());
    return;
  }
  show.cues.play('blast', show.roll());
  popAt(show, 'BOOM', x, y - 90, 0xffa53a, 34, BOOM);
}

function onHurt(show: Show, s: FuryState, ev: Of<'hurt'>) {
  show.cast.contact(show.pony, s, ev);
  const impact = show.cast.blows.point(ev.uid);
  show.pony.hurt(s, ev, show.cast.portrait(s, ev), impact);
  show.arena.crowd.cheer(0);
  show.ink.wound();
  show.stage.shake(0.85);
  show.gore.spray(impact?.x ?? 0, impact?.y ?? -70, 0xc81e2e, 22, -ev.side);
  show.gore.onSmack(-ev.side * 60, -120, 0xc81e2e);
  show.cues.play('hurt');
  show.cues.play('hurt-bleat');
  if (ev.fan)
    return show.banner.show({
      title: 'FAN SAVE!',
      sub: 'HALF THE HIT. WELL DONE.',
      color: GOLD,
      span: 1.05,
      move: 'trick',
    });
  popAt(show, ouch(show.roll()), 0, -190, RED, 30);
}

/** A chime that climbs with the coins: a few, a handful, a jackpot. */
function coinCue(n: number): FuryCue {
  if (n < 4) return 'coins-few';
  return n < 9 ? 'coins-some' : 'coins-many';
}

function onScatter(show: Show, s: FuryState, ev: Of<'scatter'>) {
  if (s.phase === 'clear') show.hud.purse.add(ev);
  else {
    show.popups.award(ev);
    if (ev.clean && ev.count >= 3)
      popAt(show, 'FLOCK OFF!', ev.x, -ev.y - 230, 0xff86db, 27);
  }
  show.cast.scatter(ev, s.time);
}

function onKill(
  show: Show,
  s: FuryState,
  ev: Of<'kill'>,
  volley?: readonly FuryEvent[],
) {
  if (
    ev.cause === 'return' &&
    ev.kind === 'thrower' &&
    volley &&
    show.cast.counters.reserve(volley, ev, show.cast.blows, () =>
      stageKnockout(show, ev, s),
    )
  )
    return;
  stageKnockout(show, ev, s);
}

function onCoins(
  show: Show,
  s: FuryState,
  ev: Of<'coins'>,
  volley?: readonly FuryEvent[],
) {
  if (s.phase === 'clear') {
    show.hud.purse.add(ev);
    return;
  }
  if (volley && show.cast.counters.waiting.size) {
    const prior = volley[volley.indexOf(ev) - 1];
    const target =
      prior?.type === 'kill' && show.cast.counters.waiting.get(prior.uid);
    if (target) {
      target.payout = () => onCoins(show, s, ev);
      return;
    }
  }
  show.popups.award(ev);
  if (s.time - show.chimed < 0.07) return;
  show.chimed = s.time;
  show.cues.play(coinCue(ev.n));
}

/** Something bounced off a tin hat. A crowd of them rings once. */
function onClang(show: Show, s: FuryState, ev: Of<'clang'>) {
  // A braced body takes the hoof even if another hat just stole its sound.
  if (ev.side)
    show.cast.contact(show.pony, s, {
      type: 'clang',
      uid: ev.uid,
      side: ev.side,
    });
  if (ev.shell && sunStop(s.route, s.stop)) {
    show.banner.show({
      title: 'HARD BOILED!',
      sub: 'ONE LAST KICK. SCRAMBLE THE BASTARD.',
      color: GOLD,
      span: 1.25,
    });
  } else if (s.time - show.clanged < 0.5) return;
  if (!ev.shell) {
    const where = show.cast.where(ev.uid);
    if (!where) return;
    popAt(
      show,
      'CLANG!',
      where.x,
      where.y - where.h * 0.75,
      0xbfd8ff,
      24,
      INPUT,
    );
  }
  show.clanged = s.time;
  if (!ev.side) show.cues.play('clang');
}

function onRebound(show: Show, s: FuryState, ev: Of<'bonk'> | Of<'block'>) {
  // The two guarded flanks answer independently. Mercy rebounds share the field cue.
  if (ev.type === 'bonk' && ev.guarded && s.phase !== 'clear')
    show.cues.play(ev.side === -1 ? 'guard-left' : 'guard-right');
  show.cast.contact(show.pony, s, ev);
  onMisc(show, ev);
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
export function directCombat(
  show: Show,
  s: FuryState,
  ev: FuryEvent,
  volley?: readonly FuryEvent[],
) {
  switch (ev.type) {
    case 'kick':
    case 'super':
      return onKick(show, s, ev, volley);
    case 'hit':
      return onHit(show, s, ev);
    case 'bowled':
      return onBowled(show, s, ev);
    case 'shot':
      show.cast.fire(s, ev.owner, ev.uid);
      return show.cast.enter(s, ev.uid, show.stage.layout.span);
    case 'bonk':
    case 'block':
      return onRebound(show, s, ev);
    case 'kill':
      return onKill(show, s, ev, volley);
    case 'scatter':
      return onScatter(show, s, ev);
    case 'blast':
      return onBlast(show, s, ev, volley);
    case 'hurt':
      return onHurt(show, s, ev);
    case 'vip':
      if (ev.outcome === 'spared') {
        popAt(show, 'SPARED +500', ev.x, -180, 0x8dff9a, 26);
        show.cues.play('spared');
      }
      return;
    case 'coins':
      return onCoins(show, s, ev, volley);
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

function driveNote(chain: number) {
  if (chain === 2) return 'bowl-low';
  return chain === 3 ? 'bowl-mid' : 'bowl-high';
}
