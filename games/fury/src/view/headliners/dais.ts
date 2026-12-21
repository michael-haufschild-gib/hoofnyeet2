import { ease } from '../../../../../packages/core/src/index';
import { PERCH } from '../../sim/combat/blast';
import type { EnemyPlacement } from '../../sim/combat/paths';
import { SPAWN, STRIKE } from '../../sim/tuning';
import type { Enemy } from '../../sim/types/types';
import type { Layout } from '../controls/layout';
import { Aura } from '../shaders/aura';
import type { Headliner } from './headliner';

/** Flight space in world units, below the score rail or above the reflected pads. @hot */
export function headlinerRoom(layout: Layout) {
  const { roof, play, pads, ground, board, ui, zoom } = layout;
  const gap = roof
    ? Math.min(play, pads.L.y) - roof
    : ground - board.bout.statusY - 24 * ui;
  // Reserve a readable silhouette even if the two-line board fills the sky.
  return Math.max(140, gap / zoom);
}

function enterStage(at: EnemyPlacement, span: number, progress: number) {
  const brake = 1 - ease.smoothstep((progress - 0.28) / 0.14);
  const drive = 1 - ease.smoothstep(progress / 0.28);
  at.d = PERCH - brake * 17 + (span + 225 - PERCH + 17) * drive;
  at.x = at.side * at.d;
  at.y = 0;
}

/** Fraction of the boss's natural size lost to the depth of the phone perch. @hot */
export function perchPull(span: number) {
  return 0.26 * ease.smoothstep((390 - span) / 100);
}

/** A vault travels between the two painted perches. Only a grounded weapon needs
 * to stop short of Buttercup, or that clearance flips sign at the top. @hot */
export function seatHeadliner(
  boss: Headliner,
  e: Enemy,
  at: EnemyPlacement,
  span: number,
  room: number,
) {
  const arc = e.path;
  const crossing = arc.type === 'arc' && arc.from * arc.to < 0;
  if (e.actor === 'blueSun') Aura.trackDisc(boss.view, crossing);
  if (crossing) {
    const pull = perchPull(span);
    const base = 1 - pull;
    at.x *= 1 - (pull * (PERCH - STRIKE)) / PERCH;
    // Send the crest upstage only when the face would cross the rail.
    // Both rise and depth follow the same parabola back to full size.
    const face = arc.apex + boss.flightHeight;
    const crest = room > 0 ? Math.min(base, room / face) : base;
    const scale = base + (crest - base) * (at.y / arc.apex);
    at.y *= crest;
    return scale;
  }
  if (boss.entrance < 1) enterStage(at, span, boss.entrance);
  const scale = fitHeadliner(e, at, span);
  const reach = at.side * (at.x + boss.contact.x * scale);
  const clear = Math.max(0, 28 + at.d * 0.39 - reach);
  at.x += at.side * clear * ease.smoothstep((PERCH - at.d) / 58);
  return scale;
}

/**
 * A phone has only forty units behind the perch. Put both bosses and
 * their barrels one step upstage. Project around the strike line so the
 * two trajectories still meet a planted heel. Keep entrances offscreen.
 * @hot
 */
export function fitHeadliner(e: Enemy, at: EnemyPlacement, span: number) {
  const boss = e.kind === 'boss';
  if (!boss && (e.path.type !== 'lob' || e.path.height === undefined)) return 1;
  const pull = perchPull(span);
  const depth = Math.max(0, Math.min(PERCH, at.d) - STRIKE);
  const arrive = 1 - ease.smoothstep((at.d - PERCH) / (SPAWN - PERCH));
  at.x -= at.side * pull * depth * arrive;
  // An airborne round returns to full size as it approaches the hoof.
  const scale = 1 - pull * (boss ? 1 : ease.smoothstep(depth / 52));
  at.y *= scale;
  return scale;
}
