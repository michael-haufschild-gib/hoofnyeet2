import type * as physics from '../../../../../packages/physics/src/index';

/** The gore world's layers: the ground, the pony's limbs, and the bodies of the slain. */
export type GoreLayer = 'ground' | 'pony' | 'debris';

/**
 * A body flung into a GoreWorld: held `hold` steps where it was hit, then
 * tumbling, until it is frozen (its body despawned) to make room for
 * another. `at` is its x, y and angle at the last two steps, the angle
 * unwound so the two never part by more than half a turn.
 */
export interface Flung {
  readonly desc: physics.BodyDesc<GoreLayer>;
  hold: number;
  state: 'held' | 'tumbling' | 'frozen';
  /** Consecutive physics steps with no visible roll or slide. */
  still: number;
  body: physics.BodyId | null;
  readonly at: Float64Array;
}

/** A box `w` by `h` px thrown from (x, y) at vx, vy px/s, spinning at `spin` rad/s. */
export interface Throw {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly vx: number;
  readonly vy: number;
  readonly spin: number;
}

/** A full turn, radians. */
const TURN = 2 * Math.PI;

/** Moves the last place in `at` back and keeps the read at `o` as the new one. */
export function captureTumble(
  body: Flung,
  read: Float64Array,
  o: number,
  fallStep: number,
) {
  const at = body.at;
  at.copyWithin(0, 3, 6);
  at[3] = read[o + 1] ?? 0;
  at[4] = read[o + 2] ?? 0;
  const turn = (read[o + 3] ?? 0) - (at[2] ?? 0);
  at[5] = (at[2] ?? 0) + turn - TURN * Math.round(turn / TURN);
  body.still = supportedAtRest(at, read[o + 5] ?? 0, fallStep)
    ? body.still + 1
    : 0;
}

function supportedAtRest(at: Float64Array, vy: number, fallStep: number) {
  const dx = (at[3] ?? 0) - (at[0] ?? 0);
  const dy = (at[4] ?? 0) - (at[1] ?? 0);
  const roll = (at[5] ?? 0) - (at[2] ?? 0);
  // In low gravity a free-falling body can hang inside one pixel for four steps.
  // Its vertical speed can only stay within one gravity step while supported.
  return (
    Math.abs(vy) <= fallStep &&
    dx * dx + dy * dy < 0.81 &&
    Math.abs(roll) < 0.04
  );
}
