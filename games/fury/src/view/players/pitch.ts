import { realmAt } from '../../sim/content/realms';
import { partnerOf } from '../../sim/content/venues';
import { ease } from '../../../../../packages/core/src/index';
import { lobSpan } from '../../sim/combat/scripts';
import { THROW_FROM } from '../../sim/chart/compose';
import { laneDepth, laneRise } from './runway';
import { actorDef, type ActorId } from '../../sim/content/roster';
import type { Enemy, FuryState } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { Player } from './player';
import { wearMask } from '../ward/fittings';

/** Only armed throwers and porters carry separate passenger tickets. */
export function pitchLoad(s: FuryState, e: Enemy) {
  if (e.kind === 'thrower') return realmAt(s.route, s.stop).shot;
  if (e.kind === 'bearer' || e.kind === 'spring') return partnerOf(e.actor);
  return null;
}

const HANG = 0.04;
const RELEASE = 0.2;
const RECOVERED = HANG + RELEASE;

/** A lob keeps the hand's offset. A rising prize keeps the seat's world position. */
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
  private readonly covered: boolean;
  constructor(parent: Player, art: FuryArt, round: ActorId, covered = false) {
    this.parent = parent;
    this.art = art;
    this.round = round;
    this.covered = covered;
    parent.view.once('destroyed', () => this.held?.view.destroy());
  }

  private load(e: Enemy, time: number, wind: number) {
    const actor = this.parent;
    const part = this.held ?? new Player(this.round, this.art);
    const scale =
      (actorDef(this.round).h / (actorDef(e.actor).h * e.size)) *
      (0.25 + 0.75 * Math.min(1, (wind - 0.15) / 0.72));
    part.view.position.copyFrom(actor.muzzle);
    part.view.scale.set(actor.facing === part.facing ? scale : -scale, scale);
    part.flail(time * 2.2);
    if (!this.held) {
      if (this.covered) wearMask(this.art, part.view, this.round);
      actor.view.addChild(part.view);
    }
    this.held = part;
    return part;
  }

  // The final round has left the hand. Watch it climb and drop, then
  // straighten during the last beat before marching in empty-handed.
  private watch(e: Enemy, time: number, beat: number) {
    if (this.last < 0 || e.ammo > 0 || e.path.type !== 'hold') return 0;
    const flight = (time - this.last - RECOVERED) / (lobSpan(beat) - RECOVERED);
    const lift = 0.42 * ease.smoothstep(flight / 0.34);
    const drop = 0.56 * ease.smoothstep((flight - 0.4) / 0.6);
    return (drop - lift) * ease.smoothstep((e.next - beat - time) / 0.22);
  }

  /** The spent arm hangs briefly at release before the next reach. */
  pose(e: Enemy, d: number, time: number, beat: number) {
    if (e.kind !== 'thrower') {
      this.parent.update(e, d, time);
      this.load(e, time, 1);
      return;
    }
    const ready = e.ammo > 0 && e.path.type === 'hold';
    const left = ready ? e.next - lobSpan(beat) - time : 1;
    const wind = Math.min(1, Math.max(0, 1 - left / 0.4));
    const follow = 1 - ease.smoothstep((time - this.last - HANG) / RELEASE);
    this.parent.update(
      e,
      d,
      time,
      Math.max(wind, follow),
      this.watch(e, time, beat),
    );
    if (wind >= 0.15) this.load(e, time, wind);
  }

  /** A passenger keeps wriggling even when its carrier is pinned. */
  get grip() {
    return this.held;
  }

  /** Preserve the upright carrier’s actual position and squeeze on separation. */
  take() {
    const part = this.held;
    if (!part) return null;
    const { view } = part;
    const body = this.parent.view;
    view.position.set(
      body.x + body.scale.x * view.x,
      body.y + body.scale.y * view.y,
    );
    view.scale.set(body.scale.x * view.scale.x, body.scale.y * view.scale.y);
    view.removeFromParent();
    this.held = null;
    return { part, scale: actorDef(this.round).h / 100 };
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
