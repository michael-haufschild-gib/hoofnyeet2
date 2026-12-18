import { ease } from '../../../../../packages/core/src/index';
import { lobSpan } from '../../sim/combat/scripts';
import { THROW_FROM } from '../../sim/chart/compose';
import { laneDepth, laneRise } from './runway';
import { actorDef, type ActorId } from '../../sim/content/roster';
import type { Enemy } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { wardrobe } from './pages';
import { Player } from './player';

/** Offset from the centre of the incoming lob to the actor's actual hand. */
export interface Release {
  x: number;
  y: number;
}

/**
 * The pitcher and the round have separate rigs. On the last frame of the
 * windup the very same round changes parent, keeping its size, pose and phase.
 */
export class Pitch {
  private held: Player | null = null;
  private last = -1;
  private readonly parent: Player;
  private readonly art: FuryArt;
  private readonly round: ActorId;
  constructor(parent: Player, art: FuryArt, round: ActorId) {
    this.parent = parent;
    this.art = art;
    this.round = round;
    parent.view.once('destroyed', () => this.held?.view.destroy());
  }

  private load(e: Enemy, time: number, wind: number) {
    const actor = this.parent;
    const part =
      this.held ?? new Player(this.round, wardrobe(this.art, this.round));
    const scale =
      (actorDef(this.round).h / (actorDef(e.actor).h * e.size)) *
      (0.25 + 0.75 * Math.min(1, (wind - 0.15) / 0.72));
    part.view.position.copyFrom(actor.muzzle);
    part.view.scale.set(actor.facing === part.facing ? scale : -scale, scale);
    part.flail(time * 2.2);
    if (!this.held) actor.view.addChild(part.view);
    this.held = part;
    return part;
  }

  /** The spent arm hangs briefly at release before the next reach. */
  pose(e: Enemy, d: number, time: number, beat: number) {
    const ready = e.ammo > 0 && e.path.type === 'hold';
    const left = ready ? e.next - lobSpan(beat) - time : 1;
    const wind = Math.min(1, Math.max(0, 1 - left / 0.4));
    const follow = 1 - ease.smoothstep((time - this.last - 0.04) / 0.2);
    this.parent.update(e, d, time, Math.max(wind, follow));
    if (wind >= 0.15) this.load(e, time, wind);
  }

  /** Resample the exact release, even if that tick fell between two draws. */
  fire(e: Enemy, time: number, lane: number) {
    this.last = time;
    const actor = this.parent;
    actor.update(e, e.d, time, 1);
    const part = this.load(e, time, 1);
    part.view.removeFromParent();
    this.held = null;
    const size = (actorDef(e.actor).h * e.size) / 100;
    const x = e.x + size * actor.muzzle.x * (actor.facing === e.side ? -1 : 1);
    const y = lane - e.y + size * (actor.muzzle.y - 47);
    return { part, x, y };
  }
}

/**
 * Rejoin the scheduled arc at the hoof. Spending the horizontal
 * correction early can send a round backwards through its thrower.
 * @hot
 */
export function carryLob(
  e: Enemy,
  time: number,
  pin: Release,
  at: { x: number; y: number },
  span: number,
) {
  if (e.path.type !== 'lob') return;
  const through = (time - e.born) / (e.at - e.born);
  const turn = laneDepth(span, THROW_FROM);
  at.x += (pin.x - e.side * turn) * Math.max(0, 1 - through);
  at.y -= (pin.y - laneRise(turn)) * (1 - ease.smoothstep(through / 0.43));
}
