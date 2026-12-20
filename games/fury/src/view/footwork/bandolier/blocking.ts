import { ease } from '../../../../../../packages/core/src/index';
import { commandShow } from '../../../sim/types/command';
import type { Side } from '../../../sim/types/types';

/** Phase and displacement stay on the same 120 Hz score as the command in the lane. */
export const GUNNER_SCORE = commandShow('LLXRR.RX').strikes;

/** The volley changes wings halfway through the swing. */
export function beltSwing(tick: number) {
  return ease.smoothstep((tick - 98) / 55);
}

/** All positions resolve afresh at the requested tick, including frames that crossed a shot. */
export class SlingPose {
  side: Side = 1;
  tick = 0;
  unit = 1;
  narrow = 0;
  x = 0;
  y = 0;
  hoofX = 0;
  hoofY = 0;
  ground = 0;
  turn = 0;
  swing = 0;
  flight = 0;
  entry = 0;
  release = 0;
  kick = 0;
  drag = 0;
  round = 0;
  look = 0;
  lift = 0;

  private recoil(tick: number) {
    this.round = 0;
    this.kick = 0;
    this.drag = 0;
    this.look = 0;
    this.lift = 0;
    for (let i = 0; i < GUNNER_SCORE.length; i++) {
      const note = GUNNER_SCORE[i];
      if (!note) continue;
      const age = tick - note.tick;
      const ready = i === 3 ? 39 : 7;
      if (age < -ready) continue;
      this.round = i;
      this.look = ease.smoothstep((age + ready) / Math.min(ready, 16));
      if (age < 0) continue;
      const punch =
        (0.59 + 0.41 * ease.outCubic(age / 2)) *
        (1 - ease.smoothstep((age - 2) / 10));
      this.kick = Math.max(this.kick, punch);
      this.lift = Math.max(this.lift, punch * ease.smoothstep(age / 4));
      this.drag += ease.outCubic(age / 14);
    }
  }

  /** Recoil takes the feet out. The anchored belt then carries the hips in one continuous arc. */
  set(tick: number, side: Side, width: number, height: number) {
    this.recoil(tick);
    this.tick = tick;
    this.side = side;
    const tall = width < height;
    this.ground = height * (tall ? 0.83 : 0.76);
    const pony = Math.min(width / (tall ? 580 : 760), height / 470);
    const space = Math.min(width / 490, height / 488);
    this.narrow = ease.smoothstep((1050 - width / space) / 560);
    this.unit = Math.min(width / (490 + 68 * this.narrow), height / 488);
    this.hoofX = width * 0.5 - side * 34 * pony;
    this.hoofY = this.ground - 47 * pony;
    this.entry = ease.outCubic(tick / 37);
    this.swing = beltSwing(tick);
    this.flight = 4 * this.swing * (1 - this.swing);
    this.release = ease.linear((tick - 200) / 54);
    const air = ease.outQuad(this.release);
    const arc = this.flight;
    const slump = ease.smoothstep((tick - 86) / 11) * (1 - this.swing);
    const step = 1 - this.entry;
    const start =
      -0.237 -
      0.07 * this.narrow -
      (0.021 - 0.005 * this.narrow) * Math.min(3, this.drag);
    const end = 0.237 + 0.03 * this.narrow + 0.021 * Math.max(0, this.drag - 3);
    const x =
      start +
      (end - start) * this.swing -
      0.73 * step +
      0.66 * ease.inQuad(this.release);
    this.x = width * (0.5 + side * x);
    const base = this.ground - (121 - 15 * slump) * this.unit;
    const reverse = height * (tall ? 0.345 : 0.3);
    this.y =
      base +
      (reverse - base) * this.swing -
      height * 0.122 * arc +
      this.unit *
        (5 * this.kick -
          28 * step -
          51 * air +
          221 * this.release * this.release);
    this.turn =
      Math.PI * this.swing +
      0.27 * step -
      0.1 * this.kick -
      0.19 * slump +
      0.19 * arc +
      1.83 * Math.PI * air;
  }
}
