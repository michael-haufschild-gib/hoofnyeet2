import type { Enemy } from '../../sim/types/types';
import { SPAWN } from '../../sim/tuning';
import { alleyDepth } from './alley';

/** The cue and the actual blow stay on the same rail, even under a full camera punch. */
export function safeToe(span: number) {
  return (span - 48) / 1.12;
}

/**
 * Narrow stages bend upstage after the sweet spot. The distance starts
 * with the same derivative as the flat lane and increases strictly to
 * the longest assisted strike. The entrance itself stays outside the frame.
 * @hot
 */
export function laneDepth(span: number, d: number) {
  const front = 150;
  const back = 420;
  const end = safeToe(span) - 9;
  if (d <= front || d >= SPAWN || end >= back) return 0;
  const turn = back - Math.max(front + 20, end);
  if (d >= back) return (turn * (SPAWN - d)) / (SPAWN - back);
  const t = d - front;
  const slope = turn / ((back - front - turn) * (back - front));
  return t - t / (1 + slope * t);
}

/** The far end runs up the bank so the approaching crowd can see over the front row. @hot */
export function laneRise(depth: number) {
  return depth * 0.29;
}

/** The bowling run and the headliner's fixed platform have their own sightlines. @hot */
export function approachDepth(e: Enemy, span: number, d: number) {
  if (e.kind === 'boss' || e.kind === 'shot') return 0;
  if (e.actor === 'gutterBall' || e.actor === 'pulletPin')
    return alleyDepth(span, d);
  return laneDepth(span, d);
}
