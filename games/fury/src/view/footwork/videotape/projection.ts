import { Container, Point, Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { commandShow } from '../../../sim/types/command';
import type { FootCode } from '../../../sim/types/footwork';
import type { Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import type { ContactGrid } from '../contact';

const SAW_HEIGHTS = [-107, 39, 89];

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

/** One mark per swing. A registered survivor may be struck but cannot be borrowed. */
class Take extends Point {
  readonly targets = [new Point(), new Point(), new Point()] as const;
  tick = 0;
  lane = 0;
  capacity = 0;
  first = 0;
  hits = 0;
  loans = 0;
  struck = false;
  held = false;
  sumX = 0;
  sumY = 0;
  launch = 141;
  elevation = 0;
  carrier?: Container;

  cue(tick: number, lane: number, capacity: number, first: number) {
    this.tick = tick;
    this.lane = lane;
    this.capacity = capacity;
    this.first = first;
    this.carrier = undefined;
    this.hits = this.loans = this.sumX = this.sumY = 0;
  }

  private approach(frame: TapeFrame, index: number, grid?: ContactGrid) {
    const lane = this.lane || (frame.practice ? 0 : frame.side);
    this.set(
      frame.cx +
        lane * frame.w * (0.232 + Math.min(0.072, this.tick * 0.00037)),
      frame.ground -
        (frame.practice ? this.elevation + (this.lane ? 78 : 131) : 0) *
          frame.u,
    );
    if (
      frame.practice ||
      grid?.lead?.strike !== index ||
      frame.tick >= this.tick
    )
      return;
    const follow = ease.smoothstep((frame.tick - this.tick + 40) / 24);
    this.x += (frame.cx + grid.lead.x * grid.zoom - this.x) * follow;
    this.y += (frame.ground + grid.lead.y * grid.zoom - this.y) * follow;
  }

  private rehearse(p: TapeFrame, target: Point, rank: number) {
    if (this.lane) {
      const offset = rank - (this.capacity - 1) * 0.5;
      target.set(
        this.x + this.lane * offset * Math.min(p.w * 0.124, p.u * 82),
        this.y,
      );
      return;
    }
    const lane = p.side * (rank === 1 ? -1 : 1);
    if (p.saw) {
      target.set(
        p.cx + lane * p.w * (rank === 0 ? 0.217 : 0.382),
        this.y + p.u * (SAW_HEIGHTS[rank] ?? 0),
      );
      return;
    }
    target.set(p.cx + lane * p.w * 0.215, this.y - 11 * p.u);
  }

  private marks(frame: TapeFrame) {
    const first = this.struck ? this.hits : 0;
    for (let i = first; i < this.capacity; i++) {
      const target = this.targets[i];
      if (!target) continue;
      if (frame.practice) this.rehearse(frame, target, i);
      else target.set(this.x + this.lane * i * frame.u * 67, this.y);
    }
    if (frame.practice && !frame.flail && this.capacity)
      this.copyFrom(this.targets[0]);
  }

  aim(frame: TapeFrame, index: number, grid?: ContactGrid) {
    this.struck = frame.tick >= this.tick && (frame.practice || this.hits > 0);
    this.held = this.struck && (frame.practice || this.loans > 0);
    if (this.struck && this.hits) {
      // The swinging lawyer lands across a whole group. The other tools
      // lead with the nearest body and trail through the remaining marks.
      if (frame.flail) this.set(this.sumX / this.hits, this.sumY / this.hits);
      else this.copyFrom(this.targets[0]);
    } else this.approach(frame, index, grid);
    this.marks(frame);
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
  flail = false;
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
    this.flail = code === 'LLXRR.LL';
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
  sample(tick: number, w: number, h: number, grid?: ContactGrid) {
    this.tick = tick;
    this.w = w;
    this.h = h;
    this.cx = w * 0.5;
    const tall = w < h;
    this.ground = grid?.ground ?? h * (tall ? 0.83 : 0.76);
    const pony = grid?.zoom ?? Math.min(w / (tall ? 580 : 760), h / 470);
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
    for (let i = 0; i < this.takes.length; i++)
      this.takes[i]?.aim(this, i, grid);
  }
}
