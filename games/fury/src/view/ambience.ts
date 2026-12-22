import { KNOCKOUT_TIME, PHASE_TIME } from '../sim/tuning';
import { venueAt } from '../sim/content/venues';
import type { FuryState } from '../sim/types/types';
import { bodyCount, vigil } from '../content/quips';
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
    show.cues.play('wiper');
  };
  show.arena.omens.onBury = (count, x, y) => {
    say('HERE LIES ATTEMPT ' + count, x, y, 0xb0a0a8);
  };
  show.arena.radar.onTicket = (speed, verdict, x, y) => {
    say(speed + '\n' + verdict, x, y, 0xffe066);
    show.cues.play('ticket');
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
  const { arena } = show;
  const done =
    s.phase === 'pick' ||
    (s.phase === 'clear' && s.time - s.since >= KNOCKOUT_TIME);
  if (done && !arena.milepost.up) {
    const was = s.tally.kills - s.checkpoint.tally.kills;
    arena.depart(venueAt(s.route, s.stop), was);
  }
  const flown = s.phase === 'travel' ? s.time - s.since : 0;
  // Leave the pick and the half-way backdrop upload their own frames.
  // Use a crossing instead of one exact tick, even on a slow phone.
  const weather = PHASE_TIME.travel / 4;
  if (flown >= weather && arena.speed < weather * THRUST)
    arena.prepareSky(venueAt(s.route, s.stop + 1).id);
  arena.speed = Math.min(CRUISE, flown * THRUST);
}

/**
 * The small things going on behind the fight, told what they need to know of
 * the run each frame. None of it feeds back into the simulation.
 */
export function ambience(show: Show, s: FuryState) {
  const { omens, sign } = show.arena;
  if (
    (s.phase === 'intro' || s.phase === 'wave') &&
    show.cast.dive &&
    show.stage.scenery.live?.flumeFlooded
  )
    show.cast.dive.flood(s.time);
  const alive = s.phase === 'wave' || s.phase === 'boss';
  omens.dying = alive && s.pony.maxHearts > 1 && s.pony.hearts <= 1;
  omens.mark(s.checkpoint.tries);
  sign.report(s.tally.kills, s.time);
  tally(show, s);
  leave(show, s);
}
