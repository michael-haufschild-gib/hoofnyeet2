import { Container, Point, Sprite } from 'pixi.js';
import { commandShow } from '../../../sim/types/command';
import type { FootCode } from '../../../sim/types/footwork';
import type { Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';

/** Atlas registration points stay in the original 288 px cells. */
export function filmProp(
  art: FuryArt,
  parent: Container,
  cell: number,
  label: string,
  x = 144,
  y = 144,
) {
  const sprite = parent.addChild(new Sprite(art.stuntProp('LLXRR', cell)));
  sprite.label = label;
  sprite.anchor.set(x / 288, y / 288);
  return sprite;
}

/** A handheld group lands at its centre of mass. Each victim still has a separate contact. */
class Take extends Point {
  readonly targets = [new Point(), new Point(), new Point()];
  tick = 0;
  lane = 0;
  capacity = 0;
  first = 0;
  hits = 0;
  sumX = 0;
  sumY = 0;
  launch = 141;
  elevation = 0;

  cue(tick: number, lane: number, capacity: number, first: number) {
    this.tick = tick;
    this.lane = lane;
    this.capacity = capacity;
    this.first = first;
    this.hits = this.sumX = this.sumY = 0;
  }

  aim(frame: TapeFrame) {
    if (this.hits && frame.tick >= this.tick) {
      this.set(this.sumX / this.hits, this.sumY / this.hits);
    } else
      this.set(
        frame.cx +
          this.lane * frame.w * (0.232 + Math.min(0.072, this.tick * 0.00037)),
        frame.ground - (this.elevation + (this.lane ? 78 : 131)) * frame.u,
      );
    for (let i = 0; i < this.capacity; i++)
      this.targets[i]?.set(
        this.x + this.lane * (i - (this.capacity - 1) * 0.5) * frame.u * 67,
        this.y,
      );
  }
}

/** The only timeline is the 120 Hz command score. Reprojection is safe on a held frame. */
export class TapeFrame {
  readonly a = new Take();
  readonly b = new Take();
  readonly c = new Take();
  readonly d = new Take();
  readonly takes = [this.a, this.b, this.c, this.d];
  side: Side = 1;
  practice = false;
  cut = false;
  saw = false;
  narrow = 0;
  exit = 0;
  tick = 0;
  u = 1;
  w = 1;
  h = 1;
  cx = 0;
  ground = 0;
  headroom = 0;
  hoofX = 0;
  hoofY = 0;

  /** Reserve each strike's full number of slots. A miss cannot shift later hits. */
  start(code: FootCode, side: Side, practice: boolean) {
    this.side = side;
    this.practice = practice;
    this.cut = code === 'LLXRR.LLR';
    this.saw = code === 'LLXRR.LRL';
    // A two-lane trail comes from the opening bridle, then the owner's boots.
    this.c.launch = code === 'LLRRX.RX' ? 224 : 141;
    this.d.launch = code === 'LLRRX.RX' ? 23 : 141;
    const score = commandShow(code);
    this.exit = score.ticks + 62;
    let count = 0;
    for (let i = 0; i < this.takes.length; i++) {
      const hit = score.strikes[i];
      const n = hit && hit.count !== 'all' ? hit.count : 0;
      this.takes[i]?.cue(hit?.tick ?? 0, -side * (hit?.side ?? 0), n, count);
      count += n;
    }
  }

  /** The same stage and pony registration in the drill, in play and on rotation. */
  sample(tick: number, w: number, h: number) {
    this.tick = tick;
    this.w = w;
    this.h = h;
    this.cx = w * 0.5;
    const tall = w < h;
    this.ground = h * (tall ? 0.83 : 0.76);
    const pony = Math.min(w / (tall ? 580 : 760), h / 470);
    this.hoofX = this.cx - this.side * 34 * pony;
    this.hoofY = this.ground - 47 * pony;
    this.u = Math.min(w / 520, h / 465);
    this.headroom = Math.min(
      1,
      Math.max(0, (this.ground / this.u - 354) / 141),
    );
    this.narrow = Math.min(1, Math.max(0, (850 - w / this.u) / 330));
    // On a phone the return stroke has room over the ears instead of beside them.
    this.b.elevation = this.saw ? this.narrow * (17 + this.headroom * 81) : 0;
    this.c.elevation = this.cut ? this.narrow * (72 + this.headroom * 94) : 0;
    if (this.saw) this.d.launch = 233 + 146 * this.headroom;
    this.d.elevation = this.saw ? this.d.launch - 131 : 0;
    for (const shot of this.takes) shot.aim(this);
  }
}
