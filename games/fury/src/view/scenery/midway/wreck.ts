import { ease } from '../../../../../../packages/core/src/index';
import type { Side } from '../../../sim/types/types';
import { midwayArc } from './mechanism';

const FLIGHT = 0.43;
const ENTRY = 0.57;
const FULL_TRAVEL = 9;

class Stroke {
  private stamp: number | null = null;
  private extension = 0;
  private pending = 0;
  count = 0;
  pulse = 0;
  flight = 1;
  travel = 0;

  /** A second kick during a stroke inherits the unfinished part of the first tooth. */
  private remaining(seconds: number) {
    if (this.stamp === null) return 0;
    return this.pending * (1 - ease.outQuad((seconds - this.stamp) / 0.24));
  }

  // A second blow starts where the arm is, even if no frame saw the first one.
  private lunge(t: number) {
    if (t >= 0.79) return 0;
    return (
      this.extension * (1 - ease.smoothstep(t / 0.13)) +
      ease.smoothstep(t / 0.16) -
      ease.smoothstep((t - 0.46) / 0.33)
    );
  }

  get reach() {
    return this.lunge(this.flight);
  }

  push(seconds: number) {
    if (this.stamp !== null)
      this.extension = this.lunge((seconds - this.stamp) / FLIGHT);
    this.pending = 1 + this.remaining(seconds);
    this.stamp = seconds;
    this.count++;
  }

  sample(seconds: number) {
    if (this.stamp === null) return;
    const elapsed = seconds - this.stamp;
    const residual = this.remaining(seconds);
    this.travel = this.count - residual;
    this.flight = ease.linear(elapsed / FLIGHT);
    this.pulse = Math.min(
      1.17,
      0.85 * midwayArc(elapsed + 0.018, 0.39) + 0.27 * residual,
    );
  }
}

/** A single broken mechanism per painting. Each leg can push it independently on the same frame. */
export class MidwayWreck {
  private start: number | null = null;
  private wound = -1;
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
    if (this.left.count + this.right.count === FULL_TRAVEL)
      this.wound = Math.max(ENTRY, seconds - this.start);
  }

  /** The spring can trip between frames. Finish seating the mechanism before it can let go. */
  get releaseAge() {
    return this.wound < 0 ? -1 : this.elapsed - this.wound;
  }

  mix(source: number, target: number) {
    return source + (target - source) * this.entered;
  }

  /** A hidden mirror can join the trip at any time without replaying intermediate poses. @hot */
  sample(seconds: number) {
    if (this.start === null || seconds < this.start) return null;
    this.elapsed = seconds - this.start;
    this.entered = ease.smoothstep(this.elapsed / ENTRY);
    this.impact = midwayArc(this.elapsed, ENTRY);
    this.left.sample(seconds);
    this.right.sample(seconds);
    this.swing = this.right.pulse - this.left.pulse;
    this.lift = Math.min(1.48, this.left.pulse + this.right.pulse);
    this.power = ease.linear(
      (this.left.travel + this.right.travel) / FULL_TRAVEL,
    );
    return this;
  }
}
