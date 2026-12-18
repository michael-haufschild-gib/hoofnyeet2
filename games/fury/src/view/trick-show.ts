import { TRICKS } from '../sim/gear/tricks';
import type { FuryEvent, TrickId } from '../sim/types/types';
import { toUnit, type Show } from './show';

type Trick = Extract<FuryEvent, { type: 'trick' }>;

function shockAt(show: Show, x: number, strength: number) {
  const at = toUnit(show.stage.layout, x, -60);
  show.grade.shock(at.x, at.y, strength);
}

const STAGING: Record<TrickId, (show: Show, ev: Trick) => void> = {
  jackhammer: (show, ev) => {
    show.stunts.jackhammer(ev.side, show.stage.layout.span);
    for (const x of show.arena.props.smash(ev.side * 300, 320, ev.side))
      show.gore.spray(x, -50, 0xc9a26a, 10, 0);
    shockAt(show, ev.side * 200, 0.9);
    show.sound.play('gallop', 1, 1.6, 3);
    show.sound.play('woodbreak', 0.8, 0.8, 2);
  },
  scissor: (show) => {
    show.stunts.scissor();
    shockAt(show, -150, 0.8);
    shockAt(show, 150, 0.8);
    show.sound.play('shave', 1, 1.3, 3);
    show.sound.play('receipt-rip', 0.8, 0.9, 2);
  },
  nado: (show) => {
    show.stunts.nado();
    show.pony.flourish('spin', 0.7);
    show.arena.crowd.cheer(0);
    shockAt(show, 0, 1.1);
    show.sound.play('wind', 1, 1.7, 3);
    show.sound.play('vacuum-pack', 0.8, 1.2, 2);
  },
  riverdance: (show) => {
    show.stunts.riverdance(show.stage.layout.span);
    show.pony.flourish('dance', 1.3);
    show.grade.impact(0.12);
    show.grade.flash(0.7);
    show.arena.crowd.rave(6);
    shockAt(show, 0, 1.5);
    show.sound.play('gallop', 1, 2, 3);
    show.sound.play('organ-applause', 1, 1, 3);
    show.sound.duck();
  },
};

/** Stages a finisher: its card, the camera and its own bit of theatre. */
export function stageTrick(show: Show, ev: Trick) {
  const trick = TRICKS[ev.id];
  show.banner.show({
    title: trick.name,
    sub: trick.cry,
    color: 0x6cf0ff,
    span: 1.1,
    minor: ev.id !== 'riverdance',
  });
  show.pony.burst(1);
  show.grade.lunge(0.05);
  show.stage.zoomPunch(0.07);
  show.stage.shake(0.55);
  STAGING[ev.id](show, ev);
}
