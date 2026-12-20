import { drivePosition } from '../../sim/combat/missiles';
import { DRIVE_SPEED } from '../../sim/tuning';
import type { FuryEvent, FuryState, Missile } from '../../sim/types/types';
import type { Corpse } from '../players/fall';
import { laneDepth, laneRise } from '../players/runway';

type Knockout = Extract<FuryEvent, { type: 'kill' }>;

/** Retain the actual outbound flight through the brief hold at the hoof. The passenger has its own acrobatics. */
export function departingDrive(s: FuryState, ev: Knockout) {
  if (ev.kind === 'bearer') return;
  for (const m of s.missiles)
    if (m.uid === ev.uid && m.turn && !m.bounced) return m;
  return undefined;
}

/** Clear the last opponent with an upstage tumble, including an early stop or a cut at the bell. @hot */
export function flyOutfield(
  c: Pick<Corpse, 'age' | 'sprite' | 'spin' | 'base' | 'spentAt'>,
  m: Missile,
  dt: number,
  span: number,
) {
  const d = drivePosition(m);
  const depth = laneDepth(span, d);
  const pass = c.age * DRIVE_SPEED;
  if (!m.pierce || m.d >= m.end || pass >= m.end) c.spentAt ??= c.age;
  const t = Math.min(1, (c.age - (c.spentAt ?? c.age)) / 0.13);
  const catchUp = Math.min(1, c.age / 0.05);
  const body = c.sprite;
  const x = m.side * (d - depth);
  const y = -46 - laneRise(depth) - 95 * t * (1.8 - t);
  body.x += (x - body.x) * catchUp;
  body.y += (y - body.y) * catchUp;
  body.rotation += c.spin * dt;
  const turn = m.turn ?? d;
  const away = Math.max(
    0,
    (d - turn) / Math.max(1, drivePosition(m, m.end) - turn),
  );
  const size = c.base * (1 - 0.44 * away) * (1 - 0.78 * t);
  const ratio = size / (Math.abs(body.scale.y) || 1);
  body.scale.set(body.scale.x * ratio, body.scale.y * ratio);
  body.alpha = 1 - t * t;
  return t >= 1;
}
