import { ease } from '../../../../../../packages/core/src/index';
import type { Side } from '../../../sim/types/types';
import { midwayArc } from './mechanism';

class Stroke {
  private stamp: number | null = null;
  private count = 0;
  private pending = 0;
  pulse = 0;
  flight = 1;
  travel = 0;

  /** A second kick during a stroke inherits the unfinished part of the first tooth. */
  private remaining(seconds: number) {
    if (this.stamp === null) return 0;
    return this.pending * (1 - ease.outQuad((seconds - this.stamp) / 0.24));
  }

  push(seconds: number) {
    this.pending = 1 + this.remaining(seconds);
    this.stamp = seconds;
    this.count++;
  }

  sample(seconds: number) {
    if (this.stamp === null) return;
    const elapsed = seconds - this.stamp;
    const residual = this.remaining(seconds);
    this.travel = this.count - residual;
    this.flight = ease.linear(elapsed / 0.43);
    this.pulse = Math.min(
      1.17,
      0.85 * midwayArc(elapsed + 0.018, 0.39) + 0.27 * residual,
    );
  }
}

/** A single broken mechanism per painting. Each leg can push it independently on the same frame. */
export class MidwayWreck {
  private start: number | null = null;
  readonly left = new Stroke();
  readonly right = new Stroke();
  elapsed = 0;
  entered = 0;
  impact = 0;
  lift = 0;
  swing = 0;
  power = 0;

  begin(seconds: number) {
    if (this.start === null) this.start = seconds;
  }

  kick(seconds: number, side: Side) {
    if (this.start === null || seconds < this.start) return;
    const foot = side === -1 ? this.left : this.right;
    foot.push(seconds);
  }

  mix(source: number, target: number) {
    return source + (target - source) * this.entered;
  }

  /** A hidden mirror can join the trip at any time without replaying intermediate poses. @hot */
  sample(seconds: number) {
    if (this.start === null || seconds < this.start) return null;
    this.elapsed = seconds - this.start;
    this.entered = ease.smoothstep(this.elapsed / 0.57);
    this.impact = midwayArc(this.elapsed, 0.57);
    this.left.sample(seconds);
    this.right.sample(seconds);
    this.swing = this.right.pulse - this.left.pulse;
    this.lift = Math.min(1.48, this.left.pulse + this.right.pulse);
    this.power = ease.linear((this.left.travel + this.right.travel) / 9);
    return this;
  }
}
