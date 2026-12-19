import { TRICKS } from '../sim/gear/tricks';
import type { FuryEvent, TrickId } from '../sim/types/types';
import { toUnit, type Show } from './show';

type Trick = Extract<FuryEvent, { type: 'trick' }>;

function shockAt(show: Show, x: number, strength: number) {
  const at = toUnit(show.stage.layout, x, -60);
  show.ink.shock(at.x, at.y, strength);
}

type StageTrick = (show: Show, ev: Trick, tick: number) => void;

const STAGING: Record<TrickId, StageTrick> = {
  jackhammer: (show, ev) => {
    show.stunts.jackhammer(ev.side, show.stage.layout.span);
    for (const x of show.arena.props.smash(ev.side * 300, 320, ev.side))
      show.gore.spray(x, -50, 0xc9a26a, 10, 0);
    shockAt(show, ev.side * 200, 0.9);
    show.cues.play('jackhammer-gallop');
    show.cues.play('jackhammer-wood');
  },
  scissor: (show) => {
    show.stunts.scissor();
    shockAt(show, -150, 0.8);
    shockAt(show, 150, 0.8);
    show.cues.play('scissor-shave');
    show.cues.play('scissor-rip');
  },
  nado: (show, _ev, tick) => {
    show.stunts.nado();
    show.pony.flourish('spin', 0.7, tick);
    show.arena.crowd.cheer(0);
    shockAt(show, 0, 1.1);
    show.cues.play('nado-wind');
    show.cues.play('nado-suck');
  },
  riverdance: (show, _ev, tick) => {
    show.stunts.riverdance(show.stage.layout.span);
    show.pony.flourish('dance', 1.3, tick);
    show.ink.impact(0.12);
    show.ink.flash(0.7);
    show.arena.crowd.rave(6);
    shockAt(show, 0, 1.5);
    show.cues.play('riverdance-gallop');
    show.cues.play('riverdance-applause');
  },
};

/** Stages a finisher: its card, the camera and its own bit of theatre. */
export function stageTrick(show: Show, ev: Trick, tick: number) {
  const trick = TRICKS[ev.id];
  show.banner.show({
    move: 'trick',
    title: trick.name,
    sub: trick.cry,
    color: 0x6cf0ff,
    span: 1.1,
    minor: ev.id !== 'riverdance',
  });
  show.pony.burst(1);
  show.ink.lunge(0.05);
  show.stage.zoomPunch(0.07);
  show.stage.shake(0.55);
  // Only earlier acts ran before the tap, even when two tricks arrive between draws.
  show.stunts.advanceTo(tick - 1);
  STAGING[ev.id](show, ev, tick);
}
