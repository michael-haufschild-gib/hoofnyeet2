import { ease } from '../../../../../../packages/core/src/index';
import type { Side } from '../../../sim/types/types';
import type { Layout } from '../../stage';

/** A whip overbends the posts into their neighbours before the wood springs back. @hot */
export function fenceRecoil(age: number) {
  if (age <= 0 || age >= 0.51) return 0;
  return Math.sin(30 * age) * (1 - ease.outQuad(age / 0.51));
}

/** One rail joint in world space, including the largest load that will fit on it. */
export class RailJoint {
  x = 0;
  y = 0;
  size = 0;
  width = 0;
  angle = 0;

  /** Below the safety board, clear of the turn, with the last rung above the camera's pole. @hot */
  place(layout: Layout, side: Side, rank: number, bow: number) {
    const { span, ground, zoom, sky } = layout;
    const inner = Math.max(150, Math.min(span * 0.36, 194));
    const room = Math.max(64, (span - 55) / 1.07 - inner);
    const columns = Math.max(2, Math.min(5, 1 + Math.floor(room / 57)));
    const row = Math.floor(rank / columns);
    const column = rank % columns;
    const bay = row === 1 ? columns - 1 - column : column;
    const pitch = Math.min(109, room / (columns - 1));
    const space = (ground - sky.signTop - sky.signScale * 104) / zoom;
    const narrow = columns === 2;
    const size = narrow
      ? Math.min(68, Math.max(56, (space - 29) / 2.48))
      : Math.min(81, pitch * 1.09);
    const flex = (rank === 0 ? 0.38 : 1) * bow;
    const left = row === 2 ? 0.83 : bay;
    this.x = side * (inner + left * pitch - 13 * flex);
    const bottom = narrow ? 86 : 108;
    const height = bottom + row * size * 0.81;
    this.y = -height - (bay % 2) * 7 - 5 * bow;
    this.width = pitch + 5;
    this.size = size;
    this.angle = side * (0.13 * flex - 0.045);
  }

  /** The rung rattles outwards before the load is pitched up another row. @hot */
  buck(from: RailJoint, side: Side, age: number) {
    if (age >= 0.48) return;
    const shift = ease.outBack(age / 0.245);
    const hop = ease.linear(age / 0.28);
    const force = Math.sin(shift * 3.14) * 4;
    this.x = from.x + (this.x - from.x) * shift + side * force;
    this.y = from.y + (this.y - from.y) * shift - 89 * hop * (1 - hop);
    this.angle +=
      0.48 *
      side *
      Math.sin(Math.max(0, age) * 36) *
      (1 - ease.outQuad(age / 0.48));
  }
}
