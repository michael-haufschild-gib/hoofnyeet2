import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { ventImpulse } from '../../scenery/vents/marks';
import {
  EndAct,
  type FinaleFrame,
  FinaleScatter,
  splitPainting,
} from '../end/stage';
import {
  DinnerAim,
  dinnerCel,
  dinnerThrust,
  kitchenBeat,
  kitchenIndex,
} from './service';

const CRACK = [
  [0, 164],
  [35, 164],
  [50, 143],
  [54, 152],
  [75, 125],
  [93, 183],
  [112, 165],
  [118, 174],
  [153, 142],
  [181, 188],
  [205, 153],
  [221, 164],
  [231, 146],
  [254, 168],
  [288, 168],
] as const;

class Imp {
  private readonly side;
  private readonly egg;
  private readonly lid;
  private readonly shell;
  private readonly yolk;
  private readonly fork;
  private readonly pieces;
  private readonly aim = new DinnerAim();
  tipX = 0;
  tipY = 0;
  private hornX = 0;
  private hornY = 0;

  constructor(art: FuryArt, rear: Container, front: Container, side: number) {
    this.side = side;
    this.egg = rear.addChild(new Container());
    const shell = art.stuntProp('LRXLL', 0);
    this.yolk = dinnerCel(art, this.egg, 1, 205, 'yolk devil');
    this.yolk.scale.x *= side;
    const edge = side < 0 ? 'west' : 'east';
    const halves = splitPainting(
      shell,
      CRACK,
      edge + ' horns',
      edge + ' shell',
    );
    this.lid = this.egg.addChild(halves.top);
    this.shell = this.egg.addChild(halves.base);
    this.fork = dinnerCel(art, front, 2, 158, edge + ' fork');
    this.fork.anchor.set(14 / 288, 168 / 288);
    this.pieces = new FinaleScatter(art, front, [
      'spark',
      'bone',
      'tooth',
      'spark',
      'spark',
    ]);
  }

  /** The head clears its shell by a hair. A second lunge knocks the horns loose. @hot */
  private crack(f: FinaleFrame, t: number, ready: number) {
    const side = this.side;
    const arrive = ease.outCubic(f.age / 0.21);
    const open = ease.outBack((f.age - f.first + 0.37) / 0.275);
    const dip = ventImpulse(t, -0.14, 0, 0.131);
    const fling = ventImpulse(t, 0, 0.114, 0.253);
    const tumble = ease.outQuad((f.age - f.last - 0.061) / 0.522);
    const balance = ventImpulse(
      f.age,
      f.second - 0.2,
      f.second + 0.068,
      f.last - 0.038,
    );
    const roll = (1 - arrive) * (f.w * 0.5 + 87);
    const size = Math.min(0.636, f.floor / 738);
    this.egg.scale.set(size);
    this.egg.x = side * (Math.min(f.w * 0.282, 246) + roll + 9 * (fling - dip));
    this.egg.rotation =
      side *
      (roll / 86 +
        0.157 * Math.sin(27 * f.age) * (1 - ready) -
        0.131 * dip +
        0.131 * fling);
    this.yolk.visible = open > 0;
    this.yolk.position.set(0, 48 - 72 * open + 15 * dip);
    this.yolk.rotation = side * (0.08 * fling - 0.134 * dip);
    this.lid.position.set(
      -side * (149 * tumble + 23 * balance),
      -98 * open -
        19 * fling -
        17 * balance -
        86 * Math.sin(Math.PI * tumble) +
        123 * tumble,
    );
    this.lid.rotation = side * (0.12 * open + 0.29 * balance + 5.3 * tumble);
    this.lid.alpha = 1 - ease.inQuad(tumble);
    this.shell.position.set(0, 31 * open + 21 * fling);
    this.shell.rotation = -side * (0.115 * open + 0.12 * dip);
    // Both shells roll on the lane, then the stolen breakfast kicks them into the air.
    const angle = this.shell.rotation + this.egg.rotation;
    const bottom =
      this.shell.y * Math.cos(this.egg.rotation) +
      Math.hypot(109 * Math.sin(angle), 138 * Math.cos(angle));
    const leap =
      ease.outQuad((t + 0.218) / 0.218) - ease.inQuad((t - 0.046) / 0.197);
    this.egg.y =
      f.floor -
      size * bottom -
      leap *
        (Math.min(f.floor * 0.36, f.floor * 0.806 - size * 443) -
          19 * dip +
          13 * fling);
  }

  /** Preserve tine width as the two endpoints move. The shaft runs from (14,168) to (280,137). @hot */
  private link(x: number, y: number, ready: number) {
    const dx = this.tipX - x;
    const dy = this.tipY - y;
    const sy = -this.side * Math.min(0.63, Math.hypot(dx, dy) / 52);
    const across = -31 * sy;
    const run = Math.sqrt(Math.max(1, dx * dx + dy * dy - across * across));
    this.fork.position.set(x, y);
    this.fork.rotation = Math.atan2(dy, dx) - Math.atan2(across, run);
    this.fork.scale.set((run / 266) * ready, sy * ready);
    this.fork.visible = ready > 0;
  }

  /** The fork butt rides the painted fist. The other devil can stab the inner horn if there is no second helping. @hot */
  private grip(ready: number) {
    const a = this.egg.rotation;
    const c = Math.cos(a) * this.egg.scale.x;
    const s = Math.sin(a) * this.egg.scale.y;
    const lid = a + this.lid.rotation;
    this.hornX =
      this.egg.x +
      this.lid.x * c -
      this.lid.y * s +
      (76 * Math.cos(lid) + 123 * Math.sin(lid)) * this.egg.scale.x;
    this.hornY =
      this.egg.y +
      this.lid.x * s +
      this.lid.y * c +
      (76 * Math.sin(lid) - 123 * Math.cos(lid)) * this.egg.scale.y;
    const reach = -121 * this.yolk.scale.x;
    const down = 14 * this.yolk.scale.y;
    const hand = a + this.yolk.rotation;
    this.link(
      this.egg.x -
        this.yolk.y * s +
        this.egg.scale.x * (reach * Math.cos(hand) - down * Math.sin(hand)),
      this.egg.y +
        this.yolk.y * c +
        this.egg.scale.y * (reach * Math.sin(hand) + down * Math.cos(hand)),
      ready,
    );
  }

  /** Both forks can raid one lane when the first two enemies arrive together. @hot */
  pose(f: FinaleFrame, at: number, index: number, rank: number, rival?: Imp) {
    const t = f.age - at;
    const ready = ease.outCubic((f.age - f.first + 0.269) / 0.183);
    this.crack(f, t, ready);
    const dir = this.side;
    const victim = f.aim(index, rank);
    const jab = dinnerThrust(t);
    const flick = ventImpulse(t, 0.018, 0.16, 0.261);
    this.aim.lineUp(
      f,
      index,
      rank,
      rival?.hornX ?? dir * Math.min(f.w * 0.236, 224),
      rival?.hornY,
    );
    const { x: tx, y: ty } = this.aim;
    const x = this.egg.x - dir * 119;
    const y = this.egg.y - 98;
    this.tipX = x + (tx - x) * jab - dir * 44 * Math.sin(Math.PI * jab);
    this.tipY = y + (ty - y) * jab - 56 * flick;
    this.grip(ready);
    this.pieces.fly(victim?.held ? t : -1, tx, ty, 116);
  }
}

/** Two shell helmets, one pair of brass pitchforks and an unlucky order of breakfast. */
export class DevilledEggs extends EndAct {
  private readonly west;
  private readonly east;

  constructor(art: FuryArt) {
    super();
    this.west = new Imp(art, this.rear, this.front, -1);
    this.east = new Imp(art, this.rear, this.front, 1);
  }

  /** @hot */
  pose(f: FinaleFrame) {
    const at = kitchenBeat(f);
    const index = kitchenIndex(f, at);
    const swap = index === 0 && (f.aim(0)?.x ?? 0) > 0;
    this.west.pose(f, at, index, swap ? 1 : 0);
    this.east.pose(
      f,
      at,
      index,
      swap ? 0 : 1,
      index === 0 ? undefined : this.west,
    );
  }

  /** The tines take the first load, then the flick sends each serving over the opposite shoulder. @hot */
  override carry(
    guest: Sprite,
    f: FinaleFrame,
    x: number,
    y: number,
    u: number,
    at: number,
    place: number,
  ) {
    const index = kitchenIndex(f, at);
    const primary = f.aim(index);
    const first = primary?.x === x && primary.y === y;
    const right = first === (index === 0 && (primary?.x ?? 0) > 0);
    const fork = right ? this.east : this.west;
    const side = right ? 1 : -1;
    const take = ease.outQuad(u / 0.08);
    const loose = ease.smoothstep((f.age - at - 0.085) / 0.155);
    const air = Math.sin(Math.PI * u);
    guest.position.set(
      x + (fork.tipX - x) * take * (1 - loose) - side * 0.43 * f.w * u * loose,
      y +
        (fork.tipY - y) * take * (1 - loose) -
        (air * (186 + 14 * (place % 2)) + u * 101) * loose,
    );
    guest.rotation = -side * (take * 0.58 + loose * 7.4);
  }
}
