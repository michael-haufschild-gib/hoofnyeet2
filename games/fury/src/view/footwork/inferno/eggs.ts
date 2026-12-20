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
import { dinnerCel, kitchenBeat } from './service';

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
  tipX = 0;
  tipY = 0;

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
    this.egg.scale.set(0.636);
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
    this.egg.position.set(
      side * 0.282 * f.w + side * 9 * (fling - dip),
      0.449 * f.h + 104 * (1 - arrive) + 19 * dip - 17 * fling,
    );
    this.egg.alpha = arrive;
    this.egg.rotation =
      side *
      (0.157 * Math.sin(27 * f.age) * (1 - ready) -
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
  }

  /** Preserve tine width as the two endpoints move. The shaft runs from (14,168) to (280,137). @hot */
  private link(x: number, y: number, ready: number) {
    const dx = this.tipX - x;
    const dy = this.tipY - y;
    const sy = -this.side * 0.63;
    const across = -31 * sy;
    const run = Math.sqrt(Math.max(1, dx * dx + dy * dy - across * across));
    this.fork.position.set(x, y);
    this.fork.rotation = Math.atan2(dy, dx) - Math.atan2(across, run);
    this.fork.scale.set((run / 266) * ready, sy * ready);
    this.fork.visible = ready > 0;
  }

  /** The east devil hoists the first morsel, then picks a fight with the other helmet. @hot */
  pose(f: FinaleFrame, at: number) {
    const t = f.age - at;
    const ready = ease.outCubic((f.age - f.first + 0.269) / 0.183);
    this.crack(f, t, ready);
    const dir = this.side;
    const strike = dir < 0 || at === f.first;
    const jab = ventImpulse(t, -0.188, 0, 0.212);
    const flick = ventImpulse(t, 0.018, 0.16, 0.261);
    const takeX = at === f.first ? 0.116 : at === f.second ? 0.175 : 0.264;
    const takeY = at === f.first ? 0.726 : at === f.second ? 0.811 : 0.765;
    const targetX = strike ? takeX : -0.178;
    const targetY = strike ? takeY : 0.302;
    const arc = strike ? 0.076 * Math.sin(Math.PI * jab) : 0;
    this.tipX =
      dir * f.w * (0.044 + (targetX - 0.044) * jab + 0.024 * flick - arc);
    this.tipY = f.h * (0.267 + (targetY - 0.267) * jab - 0.106 * flick);
    const handX = this.egg.x - dir * 47;
    const handY = this.egg.y - 16 + 14 * jab;
    this.link(handX, handY, ready);
    this.pieces.fly(t, dir * targetX * f.w, targetY * f.h, 116);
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
    this.west.pose(f, at);
    this.east.pose(f, at);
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
    const right = at === f.first && x > 0;
    const fork = right ? this.east : this.west;
    const side = right ? 1 : -1;
    const take = ease.outQuad(u / 0.18);
    const loose = ease.outQuad((u - 0.31) / 0.69);
    const catchX = fork.tipX - side * place * 6;
    const catchY = fork.tipY - (place % 2) * 18;
    guest.position.set(
      x + (catchX - x) * take + (-side * 0.307 * f.w - catchX) * loose,
      y +
        (catchY - y) * take +
        (0.32 * f.h - catchY) * loose -
        53 * 4 * loose * (1 - loose),
    );
    guest.rotation = -side * (take * 0.58 + loose * 7.4);
  }
}
