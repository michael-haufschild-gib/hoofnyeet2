/**
 * tests/fixtures/pony-pose-trace.json, recorded from PonyView in chromium,
 * with the matrix helpers the pony tests compare rig poses to it with.
 */

import { readFileSync } from 'node:fs';
import type { KickGrade, PonyInput } from '../fixtures/pony.ts';

/** A part as the trace records it: x, y, rotation, width, height, texture. */
export type Part = readonly [number, number, number, number, number, string];

/** One recorded frame: its time, the pony's facing, the rig container and every part in it. */
export interface TraceFrame {
  readonly t: number;
  readonly facing: number;
  readonly rig: readonly [number, number, number, number, number];
  readonly parts: Readonly<Record<string, Part>>;
}

/** The trace: its fixed step, the beat grid, the kicks by frame and the frames. */
export interface PoseTrace {
  readonly dt: number;
  readonly grid: { readonly beat: number; readonly zero: number };
  readonly kicks: readonly {
    readonly frame: number;
    readonly grade: KickGrade;
    readonly y: number;
  }[];
  readonly frames: readonly TraceFrame[];
}

/** A matrix in Pixi order: a, b, c, d, tx, ty. */
export type Matrix = readonly [number, number, number, number, number, number];

export const trace: PoseTrace = JSON.parse(
  readFileSync(
    new URL('../fixtures/pony-pose-trace.json', import.meta.url),
    'utf8',
  ),
);

/** m times n. */
export function compose(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

/** Translate, then rotate, then scale: a Pixi container's transform. */
export function placed(
  x: number,
  y: number,
  rotation: number,
  sx = 1,
  sy = 1,
): Matrix {
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  return [cos * sx, sin * sx, -sin * sy, cos * sy, x, y];
}

/** The rig container's world matrix on a frame: the facing flip times the container. */
export function rigMatrix(frame: TraceFrame): Matrix {
  const [x, y, rotation, sx, sy] = frame.rig;
  return compose([frame.facing, 0, 0, 1, 0, 0], placed(x, y, rotation, sx, sy));
}

/** The sim input at trace frame `index`: the latest kick at or before it. */
export function inputAt(index: number): PonyInput {
  const frame = trace.frames[index];
  if (frame === undefined) throw new Error(`no trace frame ${index}`);
  const last = trace.kicks.filter((kick) => kick.frame <= index).at(-1);
  const at = last === undefined ? undefined : trace.frames[last.frame]?.t;
  const kick =
    last === undefined || at === undefined
      ? null
      : { at, grade: last.grade, y: last.y };
  return { time: frame.t, kick, beat: trace.grid.beat, zero: trace.grid.zero };
}
