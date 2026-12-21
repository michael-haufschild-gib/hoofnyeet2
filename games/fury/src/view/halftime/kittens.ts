import { Container, Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Side } from '../../sim/types/types';
import type { FanId } from '../arena/supporters';
import type { FuryArt } from '../art';
import { pictureOf, stuntProp } from '../gear/acts';
import type { Layout } from '../stage';

const RISE = 0.25;

function paw(
  layer: Container,
  art: FuryArt,
  index: number,
  name: string,
  size: number,
) {
  const part = stuntProp(art, 'halftime', layer, index, size, name);
  part.anchor.set(0.56, 0.1);
  return part;
}

/** Each hind leg has its own clock because two hooves can connect in the same tick. */
function snap(age: number) {
  return (
    ease.outCubic(age / 0.066) * (1 - ease.smoothstep((age - 0.088) / 0.174))
  );
}

function springboard() {
  const board = new Graphics()
    .roundRect(-47, -2, 94, 13, 5)
    .fill(0x312127)
    .roundRect(-44, 0, 88, 6, 2)
    .fill(0xdf433e)
    .roundRect(-42, 0, 84, 2, 1)
    .fill(0xffd780)
    .ellipse(0, 2, 26, 3)
    .fill({ color: 0x341a22, alpha: 0.5 });
  for (const x of [-38, 38])
    board.circle(x, 5, 3).fill(0x371920).circle(x, 4, 1.8).fill(0xfff4b4);
  const context = board.context;
  board.once('destroyed', () => context.destroy());
  board.label = 'kick line';
  return board;
}

class Kitten {
  readonly seat: number;
  readonly view = new Container();
  private readonly board = springboard();
  private readonly hips = new Container();
  private readonly tail;
  private readonly left;
  private readonly right;
  private readonly mitt;
  private readonly glove;
  private readonly head;
  private readonly volunteer: Sprite;
  private readonly direction: Side;

  constructor(art: FuryArt, seat: number, fan: FanId) {
    this.seat = seat;
    this.direction = seat === 1 ? -1 : 1;
    this.view.label = 'deadpan';
    this.view.addChild(this.board, this.hips);
    this.tail = stuntProp(art, 'halftime', this.hips, 3, 71, 'swishing');
    this.tail.anchor.set(0.31, 0.9);
    this.tail.position.set(19, -5);
    const belly = stuntProp(art, 'halftime', this.hips, 1, 67, 'belly');
    belly.y = -24;
    this.mitt = paw(this.hips, art, 2, 'left mitt', 49);
    this.mitt.position.set(-19, -36);
    this.glove = paw(this.hips, art, 2, 'right mitt', 49);
    this.glove.position.set(19, -36);
    this.left = paw(this.hips, art, 2, 'left paw', 63);
    this.left.position.set(-12, -6);
    this.right = paw(this.hips, art, 2, 'right paw', 63);
    this.right.position.set(12, -6);
    this.head = stuntProp(art, 'halftime', this.hips, 0, 92, 'unimpressed');
    this.volunteer = pictureOf(art.fan(fan), 68);
    this.volunteer.label = 'crowd surfer';
    this.volunteer.visible = false;
    this.view.addChild(this.volunteer);
  }

  /** The hooves' backs meet a spectator's bum before sending them through the ceiling. */
  private boot(age: number) {
    const dir = this.direction;
    const wind = ease.outCubic(age / 0.059);
    const hit = ease.smoothstep((age - 0.055) / 0.063);
    const bow = ease.smoothstep((age - 0.205) / 0.22);
    const sweep = dir * (wind * 0.62 - hit * 2.99) * (1 - bow);
    this.left.rotation = sweep + 0.15;
    this.right.rotation = sweep - 0.15;
    this.hips.rotation = dir * (0.45 * hit - 0.21 * wind) * (1 - bow);
    this.head.rotation = -this.hips.rotation;
    const fan = this.volunteer;
    const t = ease.outCubic(age / 0.114);
    const toss = Math.max(0, age - 0.114);
    fan.visible = age >= 0 && toss < 0.42;
    fan.alpha = Math.min(1, t * 3, (0.42 - toss) * 9);
    fan.position.set(
      dir * (60 + toss * 247),
      46 - 144 * t - 1550 * toss + 470 * toss * toss,
    );
    fan.rotation = dir * (0.45 - 0.65 * t + toss * 15);
  }

  private flop(age: number) {
    const dir = this.direction;
    const fall = ease.inQuad(age / 0.22);
    const rebound =
      Math.max(0, Math.sin(Math.max(0, age - 0.22) * 17)) *
      ease.linear((0.49 - age) / 0.27);
    const tumble = ease.inQuad((age - 0.45) / 0.33);
    this.view.rotation = dir * (1.48 * fall - 0.46 * rebound + 1.94 * tumble);
    this.board.rotation = -this.view.rotation + dir * 0.22 * rebound;
    this.view.y += -42 * fall * (1 - fall) - 18 * rebound + 151 * tumble;
    this.left.rotation += dir * (1.19 * fall + 0.6 * rebound);
    this.right.rotation += dir * (1.84 * fall + 0.49 * rebound);
    this.mitt.rotation += 1.3 * fall;
    this.glove.rotation -= 1.3 * fall;
    this.head.rotation = dir * (-0.3 * fall + 0.34 * rebound);
  }

  /** Hold the planted toe at the board while the pelvis counters the other foot. */
  private plant(foot: Sprite, lift: number) {
    const lean = this.hips.rotation;
    const toe = 53 * Math.cos(foot.rotation + lean);
    const y = (-this.hips.y - foot.x * Math.sin(lean) - toe) / Math.cos(lean);
    foot.y = y + (-6 - y) * ease.outQuad(lift * 2.5);
  }

  pose(line: KittenLine, layout: Layout, time: number) {
    const age = time - line.start;
    const spring = ease.outBack((age - 0.023 * Math.abs(this.seat)) / RISE);
    const wriggle = Math.sin(age * 11 + 0.6 * this.seat);
    const l = snap(time - line.left);
    const r = snap(time - line.right);
    const twist = r - l;
    const done = time - line.end;
    const centre = this.seat === 0;
    const marker = centre ? layout.sky.bottom : layout.board.bottom;
    const room = (layout.ground - marker) / layout.zoom;
    const floor = Math.min(
      centre ? 169 : 145,
      Math.max(96, room - (centre ? 153 : 137)),
    );
    const width = Math.min(224, 0.56 * layout.span);
    this.view.position.set(width * this.seat, -floor + (1 - spring) * 138);
    this.view.alpha =
      ease.linear(spring * 2) * (1 - ease.inQuad((done - 0.55) / 0.19));
    this.hips.position.set(-3 * twist, -44 - 7 * Math.max(l, r) - 3 * wriggle);
    this.hips.rotation = -twist * 0.18 + 0.06 * wriggle;
    this.head.position.set(5 * twist, -71 + 2 * Math.cos(age * 12));
    this.head.rotation = -this.hips.rotation + twist * 0.09;
    this.tail.rotation =
      0.67 + 0.51 * Math.sin(age * 8 + this.seat) + twist * 0.43;
    this.left.rotation = 0.14 + l * 2.26 + wriggle * 0.08;
    this.right.rotation = -0.14 - r * 2.26 + wriggle * 0.08;
    this.mitt.rotation = 0.66 + 1.27 * r + 0.28 * wriggle;
    this.glove.rotation = -0.66 - 1.27 * l + 0.28 * wriggle;
    this.plant(this.left, l);
    this.plant(this.right, r);
    if (line.act === 'punt' && done >= 0) this.boot(done);
    if (line.act === 'trip') this.flop(done);
  }
}

/** A Scissor or a Riverdance carried across levels books the line. A broken tape trips all three. */
export class KittenLine {
  readonly view = new Container();
  private readonly cats;
  readonly start: number;
  act: 'dancing' | 'trip' | 'punt' = 'dancing';
  left = -1;
  right = -1;
  end = 0;

  constructor(art: FuryArt, time: number, side: Side) {
    this.view.label = 'three kittens';
    this.start = time;
    this.cats = [
      new Kitten(art, -1, 'guardFan'),
      new Kitten(art, 0, 'mouseFan'),
      new Kitten(art, 1, 'clerkFan'),
    ];
    for (const cat of this.cats) this.view.addChild(cat.view);
    this.kick(time, side);
  }

  kick(time: number, side: Side) {
    if (side === 1) this.right = time;
    else this.left = time;
  }

  finish(time: number, win: boolean) {
    if (this.act !== 'dancing') return;
    this.act = win ? 'punt' : 'trip';
    this.end = win ? time : Math.max(this.start + 0.19, time);
    // Only a carried Riverdance can win on entry. Let the boards rise
    // before the volunteers meet the six paws.
    if (win && time === this.start) this.end += RISE;
  }

  pose(layout: Layout, time: number) {
    if (this.act === 'dancing') this.end = time;
    for (const cat of this.cats) cat.pose(this, layout, time);
    return time - this.end < 0.75;
  }
}
