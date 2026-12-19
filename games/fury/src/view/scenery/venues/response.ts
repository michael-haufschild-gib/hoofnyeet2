import { ease } from '../../../../../../packages/core/src/index';
import type { Side } from '../../../sim/types/types';
import { ventImpulse } from '../vents/marks';

const MEMORY = 16;

function clamp(value: number) {
  return Math.max(-1, Math.min(1, value));
}

/** A compact history of landed swings. The two copies of the painting can
 * cross a seam or disappear during travel without integrating a hidden spring.
 */
export class VenueImpact {
  private first = -1;
  private total = 0;
  private turn = 0;
  private readonly stamps = new Float64Array(MEMORY);
  private readonly sides = new Int8Array(MEMORY);
  private readonly ages = new Float64Array(MEMORY);
  private used = 0;
  private visible = 0;
  elapsed = -1;
  hold = 0;
  hit = 0;
  sway = 0;
  winding = 0;
  steps = 0;
  weight = 0;

  /** One smooth handoff from the exact pose at the time of impact. @hot */
  blend(rest: number, broken: number) {
    return rest + (broken - rest) * this.hold;
  }

  /** @hot */
  wreck(seconds: number) {
    if (this.first < 0) this.first = seconds;
  }

  /** @hot */
  kick(seconds: number, side: Side) {
    if (this.first < 0 || seconds < this.first) return;
    const index = this.total % MEMORY;
    this.stamps[index] = seconds;
    this.sides[index] = side;
    this.total++;
    this.turn += side;
  }

  /** The delayed shock can reach the next drawer even if another hoof lands first.
   * @hot
   */
  age(order = 0) {
    if (this.elapsed < 0 || order > this.used) return -1;
    return order === this.used ? this.elapsed : (this.ages[order] ?? -1);
  }

  /** Give each successive volley its own spray until those drops have fallen.
   * @hot
   */
  burst(group: number, period: number) {
    return this.age((this.visible + period - group) % period);
  }

  /** @hot */
  frame(seconds: number) {
    if (this.first < 0) return;
    const elapsed = seconds - this.first;
    this.elapsed = elapsed;
    this.hold = ease.smoothstep(elapsed / 0.48);
    this.used = 0;
    this.visible = this.total;
    let hit = ventImpulse(elapsed, 0, 0.126, 0.61);
    let sway = hit * 0.8;
    let steps = this.total;
    let winding = this.turn;
    for (let i = 0; i < Math.min(MEMORY, this.total); i++) {
      const at = (this.total - i - 1) % MEMORY;
      const dt = seconds - (this.stamps[at] ?? 0);
      const side = this.sides[at] ?? 0;
      const left = 1 - ease.smoothstep(dt / 0.283);
      steps -= left;
      winding -= left * side;
      if (dt < 0) {
        this.visible--;
        continue;
      }
      this.ages[this.used++] = dt;
      if (dt > 0.62) continue;
      const pulse = ventImpulse(dt, 0, 0.092, 0.35);
      hit += pulse * 0.81;
      sway += side * (pulse - 0.37 * ventImpulse(dt, 0.27, 0.39, 0.62));
    }
    this.steps = Math.max(0, steps);
    this.winding = winding;
    this.weight = ease.smoothstep(this.steps / 12);
    this.hit = clamp(hit) * (0.76 + 0.24 * this.weight);
    this.sway = clamp(sway) * (0.77 + 0.23 * this.weight);
  }
}
