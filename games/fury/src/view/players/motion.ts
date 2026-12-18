import { ease } from '../../../../../packages/core/src/index';
import type { Enemy } from '../../sim/types/types';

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
const UNDEAD = 0x8fe07a;

/** What colour an attacker is when nothing is making it blink. */
function restTint(e: Enemy, member: { undead: boolean; flash: number }) {
  if (e.hard) return TINNED;
  if (e.kind === 'tank' && e.hp < e.maxHp)
    return e.hp === 1 ? 0xd08a8a : 0xeab4b4;
  return member.undead ? UNDEAD : 0xffffff;
}

/** The run-up carries a steady colour so the pose is readable in motion. */
export function tintFor(
  e: Enemy,
  member: { undead: boolean; flash: number },
  time: number,
) {
  if (member.flash > 0) return 0xff8a8a;
  if (windingUp(e, time)) return member.undead ? 0xc0ffa8 : 0xffb79f;
  return restTint(e, member);
}

/** Steel, for whoever is under one. */
const TINNED = 0xbfd8ff;
