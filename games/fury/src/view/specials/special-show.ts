import { SPECIALS } from '../../content/specials';
import { specialReady } from '../../sim/combat/charge';
import { SPECIAL_TICKS, specialReach } from '../../sim/combat/special';
import type { SpecialAttack } from '../../sim/types/special';
import { STEP } from '../../sim/tuning';
import type { FuryEvent, FuryState } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { pictureOf } from '../gear/acts';
import type { Show } from '../show';
import type { FuryStage } from '../stage';
import { BlackBelt } from './black-belt';
import { Fault } from './fault';
import { Rotor } from './rotor';

const GOLD = 0xffdb6c;
const PAYOFF = {
  quake: { chip: 'clod', cry: 'KRAK!' },
  dung: { chip: 'corn', cry: 'SPLAT!' },
  copter: { chip: 'link', cry: 'MINCED!' },
} as const;

/** A fresh charge and a deliberate button press can land in either order on the same tick. */
export function stageSpecial(
  show: Show,
  s: FuryState,
  event: Extract<FuryEvent, { type: 'special' }>,
) {
  const card = SPECIALS[event.id];
  if (event.stage === 'ready') {
    if (specialReady(s))
      show.banner.show({
        title: 'SPECIAL READY!',
        sub: card.name + ' · BOTH SIDES',
        color: GOLD,
        span: 1.25,
        minor: true,
      });
    return;
  }
  show.banner.show({
    title: card.name,
    sub: card.cry,
    color: GOLD,
    span: 1.15,
  });
  show.pony.burst(0.22);
  show.stage.zoomPunch(0.045);
  show.arena.crowd.rave(3);
}

/** Each struck target throws a fragment of the thing that hit it. */
export function specialHit(
  show: Show,
  attack: SpecialAttack,
  ev: Extract<FuryEvent, { type: 'hit' }>,
) {
  const reward = PAYOFF[attack.id];
  const bit = pictureOf(show.art.stunt(reward.chip), 33 + show.roll() * 16);
  const from = -ev.y - 56;
  const distance = 84 + show.roll() * 146;
  const height = 96 + show.roll() * 90;
  const span = 0.53 + show.roll() * 0.26;
  const fling = ev.side * distance;
  show.extras.play(span, bit, (k) => {
    bit.position.set(
      ev.x + fling * k,
      from * (1 - k) - height * 4 * k * (1 - k),
    );
    bit.rotation = ev.side * k * 8;
    bit.alpha = Math.min(1, (1 - k) * 6);
  });
  if (attack.id === 'dung')
    show.gore.spray(ev.x, from, 0x88421c, 11, ev.side, 0.65);
  return reward.cry;
}

/**
 * One reusable cast for the banked attack. The sim owns every contact and
 * its radius. Sampling that same interval keeps both lanes true after a hitch.
 */
export class SpecialShow {
  private readonly fault: Fault;
  private readonly duel: BlackBelt;
  private readonly rotor: Rotor;
  private start = -1;

  constructor(stage: FuryStage, art: FuryArt) {
    this.fault = new Fault(stage, art);
    this.duel = new BlackBelt(stage, art);
    this.rotor = new Rotor(stage, art);
  }

  /** The end of an attack or death clears its props on this very frame. */
  update(show: Show, s: FuryState, renderTime: number) {
    const move = s.phase === 'dead' ? undefined : s.meter.special;
    const current = move?.startTick ?? -1;
    const fresh = this.start !== current;
    if (fresh) {
      this.start = current;
      this.fault.view.visible = move?.id === 'quake';
      this.duel.visible = move?.id === 'dung';
      this.rotor.visible = move?.id === 'copter';
    }
    if (!move) return;
    const offset = Math.max(0, Math.min(1, (renderTime - s.time) / STEP));
    const t = Math.min(1, (s.step + offset - current) / SPECIAL_TICKS[move.id]);
    const reach = specialReach(move.id, t);
    switch (move.id) {
      case 'quake':
        return this.fault.pose(show, t, reach, fresh);
      case 'dung':
        return this.duel.pose(t, reach);
      case 'copter':
        return this.rotor.pose(show.pony, t, reach);
    }
  }
}
