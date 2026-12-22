import { ease } from '../../../../../packages/core/src/index';
import { PERCH } from '../../sim/combat/blast';
import type { EnemyPlacement } from '../../sim/combat/paths';
import { SPAWN, STRIKE } from '../../sim/tuning';
import type { Enemy } from '../../sim/types/types';
import { perchPull } from '../openers/perch';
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
  if (e.bout && arc.type !== 'arc' && !e.ammo) {
    at.x = at.side * (STRIKE + scale * (PERCH - STRIKE - boss.axle));
    return scale;
  }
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

/** Begin in the actual phone-scaled opening. From the crest, the worker owns its full lane. @hot */
export function leaveHatch(
  e: Enemy,
  time: number,
  span: number,
  body: { x: number; y: number; h: number; sprite: Headliner['view'] },
) {
  const path = e.path;
  if (!e.job || path.type !== 'arc' || !path.fromY) return;
  const w = 1 - ease.smoothstep((time - path.at) / (path.span * 0.42));
  if (w <= 0) return;
  const pull = perchPull(span);
  const x = path.from * (1 - pull) + Math.sign(path.from) * pull * STRIKE;
  if (e.job === 'union') {
    const emerge = 1 - w * (path.at > e.born ? 0.72 : 0.6);
    body.y += body.h * (1 - emerge) * 0.47;
    body.sprite.scale.x *= emerge;
    body.sprite.scale.y *= emerge;
    body.h *= emerge;
  }
  const y = -(1 - pull) * path.fromY - body.h * 0.47;
  body.x += (x - body.x) * w;
  body.y += (y - body.y) * w;
}
