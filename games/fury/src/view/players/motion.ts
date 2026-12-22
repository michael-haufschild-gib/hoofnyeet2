import { ease } from '../../../../../packages/core/src/index';
import type { EnemyPlacement } from '../../sim/combat/paths';
import { actorDef, type ActorDef } from '../../sim/content/roster';
import type { Enemy } from '../../sim/types/types';

function fillsLane(e: Enemy) {
  return e.kind === 'tank'
    ? actorDef(e.actor).h >= 140
    : e.kind === 'grunt' && e.size > 1;
}

/** Keep one outsized lead per pack. Lock each arrival's silhouette so a kill can't inflate its neighbours. @hot */
export function entranceHeight(cast: readonly Enemy[], e: Enemy, h: number) {
  if (e.kind === 'grunt' && e.size > 1) {
    for (const other of cast)
      if (other.uid < e.uid && fillsLane(other))
        return h * Math.min(e.size, 1.2);
  }
  return h * e.size;
}

/** Vertical lift and tilt a gait adds on top of where the attacker stands (`at`). */
export function gaitPose(
  def: ActorDef,
  e: Enemy,
  at: EnemyPlacement,
  time: number,
) {
  const stride = at.d / 44;
  const wobble = Math.sin(stride * Math.PI);
  if (def.gait === 'hop')
    return { lift: Math.abs(wobble) * 24, tilt: wobble * 0.1 };
  if (def.gait === 'roll') return { lift: 0, tilt: at.x / (def.h * 0.5) };
  if (def.gait === 'fly')
    return { lift: 26 + Math.sin(time * 5 + e.uid) * 9, tilt: wobble * 0.05 };
  if (def.gait === 'float')
    return { lift: 12 + Math.sin(time * 2.6 + e.uid) * 8, tilt: wobble * 0.04 };
  if (def.gait === 'drive')
    return { lift: Math.abs(Math.sin(time * 31)) * 1.5, tilt: 0 };
  return { lift: Math.abs(wobble) * 7, tilt: wobble * 0.08 };
}

/** Momentum follows the throw, even as the body crosses over Buttercup. @hot */
export function flightTurn(e: Enemy, time: number, tilt: number) {
  const path = e.path;
  if (path.type === 'arc') {
    const turn = ease.smoothstep((time - path.at) / path.span);
    return Math.sign(path.to - path.from) * turn * (Math.PI * 2);
  }
  if (path.type === 'lob') return (time - e.born) * 11 * -e.side;
  return tilt;
}

/** Opacity of a cloaked attacker `d` units out: it fades out mid-approach and back in late. */
export function cloakAlpha(e: Enemy, d: number) {
  if (!e.cloak) return 1;
  if (d > 420) return 1;
  if (d > 340) return 0.5 + ((d - 340) / 80) * 0.5;
  if (d > 270) return 0.5;
  return Math.min(1, 0.5 + ((270 - d) / 50) * 0.5);
}

/** True while a boss is rearing back before its lunge lands. */
export function windingUp(e: Enemy, time: number) {
  return e.path.type === 'lunge' && e.at - time > e.path.span;
}

/** The colour of something that has been dead for one level. */
const UNDEAD = 0xb2ed9b;

/** What colour an attacker is when nothing is making it blink. */
function restTint(e: Enemy, member: { undead: boolean }) {
  if (e.hard) return TINNED;
  if (e.kind === 'tank' && e.hp < e.maxHp)
    return e.hp === 1 ? 0xd08a8a : 0xeab4b4;
  return member.undead ? UNDEAD : 0xffffff;
}

/** The run-up carries a steady colour so the pose is readable in motion. */
export function tintFor(e: Enemy, member: { undead: boolean }, time: number) {
  if (windingUp(e, time)) return member.undead ? 0xe0ffbd : 0xffb79f;
  return restTint(e, member);
}

/** Steel, for whoever is under one. */
export const TINNED = 0xbfd8ff;
