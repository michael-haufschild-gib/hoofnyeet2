import { realmAt, realmName } from '../realms';
import type { FuryState } from '../types';
import { bodyCount, vigil } from './quips';
import { toScreen, type Show } from './show';

/** Gives the things behind the track their voices. Call once, after building. */
export function voiceAmbience(show: Show) {
  const say = (text: string, x: number, y: number, color: number) => {
    const at = toScreen(show.stage.layout, x, y);
    show.popups.show(text, at.x, at.y, { color, size: 19, span: 1.7 });
  };
  show.arena.omens.onWatch = (x, y) => {
    say(vigil(show.roll()), x, y, 0xd9d2ea);
  };
  show.lens.wiper.onSqueak = () => {
    show.sound.play('wringer', 0.45, 1.5, 0);
  };
  show.arena.omens.onBury = (count, x, y) => {
    say('HERE LIES ATTEMPT ' + count, x, y, 0xb0a0a8);
  };
  show.arena.radar.onTicket = (speed, verdict, x, y) => {
    say(speed + '\n' + verdict, x, y, 0xffe066);
    show.sound.play('receipt-rip', 0.4, 1.1, 0);
  };
}

/** Top speed of the track under a pony on its way to the next world. */
const CRUISE = 1200;
/** World units a second the track gains for every second of the trip. */
const THRUST = 700;

/** Remarks on the run's body count whenever it passes a round number. */
function tally(show: Show, s: FuryState) {
  const before = show.bodies;
  show.bodies = s.tally.kills;
  if (before < 0) return;
  const card = bodyCount(before, s.tally.kills);
  if (card) show.banner.queue({ ...card, color: 0xff8a5a, span: 1.3 });
}

/**
 * Once the boss is down the world puts up its leaving board, and when the
 * pony sets off the track rolls away underneath, board and all.
 */
function leave(show: Show, s: FuryState) {
  const { arena, stage } = show;
  const done = s.phase === 'clear' || s.phase === 'pick';
  if (done && !arena.milepost.up) {
    const name = realmName(realmAt(s.route, s.stop).id);
    const was = s.tally.kills - s.checkpoint.tally.kills;
    arena.depart(name, was, Math.min(230, stage.layout.span - 96));
  }
  const flown = s.phase === 'travel' ? s.time - s.since : 0;
  arena.speed = Math.min(CRUISE, flown * THRUST);
}

/**
 * The small things going on behind the fight, told what they need to know of
 * the run each frame. None of it feeds back into the simulation.
 */
export function ambience(show: Show, s: FuryState) {
  const { omens, sign } = show.arena;
  const alive = s.phase === 'wave' || s.phase === 'boss';
  omens.dying = alive && s.pony.maxHearts > 1 && s.pony.hearts <= 1;
  omens.mark(s.checkpoint.tries);
  sign.report(s.tally.kills, s.time);
  tally(show, s);
  leave(show, s);
  const mess = (s.tally.kills - s.checkpoint.tally.kills) / 50;
  const soak = Math.max(0, Math.min(1, mess));
  show.pony.soak = soak;
  show.lens.soak = show.arena.rain.active ? Math.max(0.6, soak) : soak;
}
