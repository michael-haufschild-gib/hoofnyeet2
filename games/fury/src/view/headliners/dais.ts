import { ease } from '../../../../../packages/core/src/index';
import { PERCH } from '../../sim/combat/blast';
import type { EnemyPlacement } from '../../sim/combat/paths';
import { SPAWN, STRIKE } from '../../sim/tuning';
import type { Enemy } from '../../sim/types/types';

/** Legible on the phone by the first beat. Perch swaps still cross on the full arc. @hot */
export function enterStage(at: EnemyPlacement, span: number, progress: number) {
  const brake = 1 - ease.smoothstep((progress - 0.28) / 0.14);
  const drive = 1 - ease.smoothstep(progress / 0.28);
  at.d = PERCH - brake * 17 + (span + 225 - PERCH + 17) * drive;
  at.x = at.side * at.d;
  at.y = 0;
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
  const pull = 0.26 * ease.smoothstep((390 - span) / 100);
  const depth = Math.max(0, Math.min(PERCH, at.d) - STRIKE);
  const arrive = 1 - ease.smoothstep((at.d - PERCH) / (SPAWN - PERCH));
  at.x -= at.side * pull * depth * arrive;
  // An airborne round returns to full size as it approaches the hoof.
  const scale = 1 - pull * (boss ? 1 : ease.smoothstep(depth / 52));
  at.y *= scale;
  return scale;
}
