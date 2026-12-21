import { Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { Side } from '../../../sim/types/types';
import { paintCycle } from '../paint-grid';
import { midwayArc, midwayJoint } from './mechanism';
import type { MidwaySheet } from './pages';

function mask() {
  const glasses = new Graphics({ label: 'dive goggles' });
  glasses.context.batchMode = 'batch';
  glasses.moveTo(-37, -1).lineTo(37, -3).stroke({ color: 0xe76528, width: 12 });
  for (const side of [-1, 1]) {
    glasses
      .ellipse(17 * side, -6, 17, 21)
      .fill(0xffbe43)
      .stroke({ color: 0x53332c, width: 4 });
    glasses.ellipse(17 * side, -6, 13, 17).fill(0xe4fffe);
    glasses.ellipse(17 * side + 4, -9, 6, 9).fill(0x151d40);
    glasses.circle(17 * side + 6, -13, 2.6).fill(0xffffff);
  }
  glasses
    .ellipse(4, 21, 10, 13)
    .fill(0x412342)
    .stroke({ color: 0x261f33, width: 3 });
  glasses.ellipse(3, 27, 6, 4).fill(0xf8826e);
  return glasses;
}

/** One closing gesture shared by both arms of the sea and both riders. */
export type WashClap = Readonly<{
  age: number;
  slap: number;
  close: number;
  size: number;
  offset: number;
  mid: number;
  compact: boolean;
}>;

/** Two swimmers take turns rolling over their own breaker. A kick throws the nearer hands up. */
export class WashSurfer {
  private readonly deck;
  private readonly egg;
  private readonly left;
  private readonly right;
  private readonly spray;
  private readonly bubbles;
  private readonly side;
  private width = 0;
  private launch = 0;

  constructor(
    layer: Container,
    divers: Container,
    sheet: MidwaySheet,
    side: Side,
  ) {
    this.side = side;
    this.deck = divers.addChild(new Container());
    this.deck.scale.x = -side;
    this.egg = this.deck.addChild(new Container({ label: 'diving egg' }));
    this.left = midwayJoint(this.egg, sheet, 'hand', -38, 16, 35, 58);
    this.right = midwayJoint(this.egg, sheet, 'hand', 38, 16, 35, 58);
    this.left.scale.set(-0.639, 0.639);
    this.right.scale.set(0.639);
    midwayJoint(this.egg, sheet, 'egg', 0, 0, 42.5, 56.5);
    this.egg.addChild(mask());
    this.spray = midwayJoint(this.egg, sheet, 'spray', -23, 40, 21, 35);
    this.bubbles = Array.from({ length: 4 }, () =>
      midwayJoint(layer, sheet, 'wet', 0, 0, 8, 9),
    );
  }

  fit(width: number, lane: number) {
    this.width = width;
    this.launch = ease.smoothstep(
      (width - 2.35 * lane) / Math.max(1, 1.6 * lane),
    );
    this.deck.x = this.side === 1 ? width : 0;
  }

  /** The first hand sticks. Both riders spring off the other egg's palm together. @hot */
  private highFive(clap: WashClap, size: number, y: number, height: number) {
    const { age, close } = clap;
    const squash = midwayArc(age - 0.64, 0.237);
    const pop = midwayArc(age - 0.913, 0.51);
    const framed = clap.size > 0;
    const tall = framed
      ? size + (clap.size - size) * close
      : size * (1 + 0.251 * close);
    // The two riders have mirrored parents. Both need the same screen-space offset.
    const middle = this.width * 0.5 - (framed ? this.side * clap.offset : 0);
    const cx =
      middle - (0.57 - 0.066 * squash + (framed ? 0.18 : 0.63) * pop) * tall;
    const cy = framed
      ? clap.mid + tall * (0.12 * squash - 0.04 * pop)
      : y - height * (0.168 - 0.047 * squash + 0.161 * pop);
    this.egg.position.set(
      this.egg.x + (cx - this.egg.x) * close,
      this.egg.y + (cy - this.egg.y) * close,
    );
    this.egg.scale.set(
      (tall / 113) * (1 - 0.146 * squash),
      (tall / 113) * (1 + 0.151 * squash),
    );
    this.egg.rotation += close * (0.185 + 0.165 * squash - 0.653 * pop);
    // Keep the mitts broad in the narrow channel. Pull back at the wrist on release.
    if (clap.compact) {
      this.right.scale.set(0.639 + 0.361 * close);
      this.right.x = 38 - 22 * pop * close;
    }
    this.right.rotation += close * (0.094 - this.right.rotation);
    this.left.rotation += close * (-1.46 - this.left.rotation);
  }

  /** @hot */
  ride(
    t: number,
    limit: number,
    x: number,
    y: number,
    h: number,
    lift: number,
    clap: WashClap,
  ) {
    const { age, slap, close } = clap;
    const start = paintCycle(
      (t - age) / 7.46 + (this.side < 0 ? -0.091 : 0.409),
    );
    const u = start + (1 - start) * slap;
    const phase = Math.PI * 2 * u;
    // The two headliners fill the wings on a wide stage. Carry the somersault past their shoulders.
    const climb = 0.5 - 0.5 * Math.cos(phase);
    const leap = climb + 0.75 * this.launch * climb * (1 - climb);
    const pitch = this.launch * limit * 0.27 * leap * leap;
    const swing = Math.sin(t * 12.3);
    const rise = Math.min(limit * 0.429, h * 0.262);
    this.egg.position.set(
      -0.34 * limit + (0.516 * limit + x) * leap + pitch,
      y + h * (0.118 - 0.237 * leap - 0.076 * Math.sin(phase) - 0.043 * lift),
    );
    this.egg.scale.set(rise / 113);
    this.egg.rotation =
      0.243 * Math.sin(phase) +
      Math.PI * 2 * ease.smoothstep((u - 0.381) / 0.268);
    this.left.rotation = -0.921 + 0.68 * swing + 0.228 * lift;
    this.right.rotation = 1.026 + 0.622 * swing - 0.259 * lift;
    this.right.scale.set(0.639);
    this.right.position.set(38 + 7 * close, 16 - 34 * close);
    this.spray.rotation = -1.19 - 0.43 * Math.cos(phase);
    if (close > 0) this.highFive(clap, rise, y, h);
    for (let i = 0; i < this.bubbles.length; i++) {
      const b = this.bubbles[i];
      if (!b) continue;
      const f = paintCycle(t * 0.486 + i * 0.25 + 0.32 * this.side);
      const hop = 4 * f * (1 - f);
      b.position.set(
        x + limit * (0.154 + 0.16 * f) + pitch * f,
        y +
          h *
            (0.134 - 0.187 * hop + 0.033 * Math.sin(8 * f + i) - 0.042 * lift),
      );
      b.scale.set((rise * (0.157 + 0.019 * (i % 2)) * hop) / 16);
      b.rotation = 2.72 * f;
    }
  }
}
