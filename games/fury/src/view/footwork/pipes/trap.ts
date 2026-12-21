import { Container, Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { ventImpulse } from '../../scenery/vents/marks';
import {
  EndAct,
  type FinaleFrame,
  FinaleScatter,
  stageHinge,
} from '../end/stage';
import { TheatreStrip } from '../end/seam';
import { pipeBurst, pipeCel, plumbingBeat } from './plumbing';

const CHIN = [
  [0, 146],
  [47, 138],
  [67, 151],
  [80, 181],
  [94, 195],
  [112, 193],
  [133, 203],
  [149, 208],
  [165, 205],
  [177, 198],
  [194, 199],
  [205, 197],
  [221, 199],
  [248, 201],
  [280, 202],
  [288, 202],
] as const;
const TANK = [
  [0, 151],
  [43, 150],
  [64, 164],
  [67, 130],
  [77, 119],
  [127, 112],
  [142, 61],
  [149, 31],
  [150, 0],
  [288, 0],
] as const;

function throat() {
  const mouth = new Graphics({ label: 'trapdoor tongue' });
  mouth.context.batchMode = 'batch';
  mouth
    .moveTo(-9, -2)
    .bezierCurveTo(42, -47, 95, -52, 155, -18)
    .bezierCurveTo(124, -4, 134, 44, 194, 54)
    .bezierCurveTo(141, 105, 38, 89, -9, -2)
    .fill(0x442032)
    .stroke({ color: 0x291630, width: 5, join: 'round' });
  mouth.ellipse(78, -2, 43, 28).fill(0x2b1228);
  mouth
    .moveTo(22, -4)
    .bezierCurveTo(55, -29, 98, -36, 130, -21)
    .stroke({ width: 8, color: 0x872843, cap: 'round' });
  mouth
    .moveTo(53, 9)
    .bezierCurveTo(73, 2, 120, 55, 162, 38)
    .stroke({ width: 12, color: 0x6b1e40, cap: 'round' });
  mouth
    .moveTo(8, 7)
    .bezierCurveTo(60, 7, 72, 39, 129, 34)
    .bezierCurveTo(142, 47, 124, 63, 101, 67)
    .bezierCurveTo(42, 74, 21, 36, 8, 7)
    .fill(0xcd3853);
  mouth
    .moveTo(38, 27)
    .bezierCurveTo(62, 48, 95, 51, 117, 44)
    .stroke({ width: 8, color: 0xff9398, cap: 'round' });
  return mouth;
}

class Tongue {
  readonly view = new Container({ label: 'porcelain tongue' });
  private readonly ink = new TheatreStrip(
    this.view,
    'tongue edge',
    16,
    0x451831,
  );
  private readonly tip = new TheatreStrip(
    this.view,
    'tongue curl',
    16,
    0xf45968,
  );
  x = 0;
  y = 0;

  /** The second catch reels in along the arc of the first bite. @hot */
  lick(f: FinaleFrame, x: number, y: number) {
    const t = f.age - f.first;
    const other = f.aim(0, 1);
    this.view.visible = !!other && t >= -0.157 && t < 0.202;
    if (!this.view.visible || !other) return;
    const reach = ease.outQuad((t + 0.157) / 0.157) - ease.inOutQuad(t / 0.202);
    const dx = other.x - x,
      dy = other.y - y;
    const arch = Math.min(f.floor - 155, Math.abs(dx) * 1.59);
    for (let i = 0; i <= 16; i++) {
      const u = (reach * i) / 16;
      const wave = 4 * u * (1 - u);
      const px = x + dx * u * (-4 * u * u + 6 * u - 1),
        py = y + dy * u - arch * wave;
      const rise = dy - 4 * arch * (1 - 2 * u);
      const across = dx * (3 * wave - 1);
      const span = Math.max(1, Math.hypot(across, rise));
      const nx = -rise / span,
        ny = across / span;
      const r = 12 + 6 * Math.cos(9 * u) * wave;
      this.ink.edge(
        i,
        px - nx * (r + 4),
        py - ny * (r + 4),
        px + nx * (r + 4),
        py + ny * (r + 4),
      );
      this.tip.edge(i, px - nx * r, py - ny * r, px + nx * r, py + ny * r);
      this.x = px;
      this.y = py;
    }
    this.ink.finish();
    this.tip.finish();
  }
}

/** The painted tank stays upright. Two rows of teeth swing independently about the brass pin. */
export class BogStandard extends EndAct {
  private readonly trap;
  private readonly chin;
  private readonly lid;
  private readonly gums;
  private readonly crumbs;
  private readonly paper;
  private readonly tongue = new Tongue();
  private biteX = 0;
  private biteY = 0;

  constructor(art: FuryArt) {
    super();
    this.trap = this.rear.addChild(
      new Container({ label: 'porcelain crocodile' }),
    );
    const base = art.stuntProp('LRLLX', 2);
    this.trap
      .addChild(stageHinge(base, 'tank and lever', TANK, 'upper'))
      .position.set(78, -18);
    this.gums = this.trap.addChild(throat());
    this.chin = this.trap.addChild(
      stageHinge(base, 'lower teeth', CHIN, 'lower'),
    );
    this.chin.pivot.set(-78, 18);
    this.lid = pipeCel(art, this.trap, 3, 238, 'crocodile lid');
    this.lid.anchor.set(17 / 288, 167 / 288);
    this.rear.addChild(this.tongue.view);
    this.crumbs = new FinaleScatter(art, this.front, [
      'spark',
      'tooth',
      'bone',
      'spark',
      'tooth',
      'eye',
      'spark',
    ]);
    this.paper = pipeCel(art, this.front, 11, 138, 'last sheet');
  }

  /** Set the brass pin from the closing tooth row, including through a mirrored leap. @hot */
  private chomp(f: FinaleFrame, t: number, strike: number) {
    const start = f.aim(0);
    const target = f.aim(strike);
    const lane = (start?.x ?? -101) < 0 ? -1 : 1;
    const slide = ease.smoothstep((f.age - f.first - 0.218) / 0.346);
    const pounce = ease.smoothstep((f.age - f.second - 0.171) / 0.195);
    const turn = 4 * slide * (1 - slide);
    const hop = turn + 4 * pounce * (1 - pounce);
    const side = lane + (1 - lane) * slide;
    const dir = side < 0 ? 1 : -1;
    const shut = ventImpulse(t, -0.128, 0.032, 0.226);
    const enter = ease.outQuad(f.age / 0.265);
    const leave = ease.inQuad((f.age - f.last - 0.219) / 0.509);
    const clamp =
      ease.smoothstep((t + 0.189) / 0.189) - ease.smoothstep(t / 0.172);
    const x =
      side * (104 + 44 * pounce) +
      lane * (1 - enter) * f.w * 0.65 +
      f.w * leave;
    const y =
      f.floor - 57 - (f.floor - 222) * hop - 124 * 4 * leave * (1 - leave);
    this.biteX = x + ((target?.x ?? x) - x) * clamp;
    this.biteY = y + ((target?.y ?? y) - y) * clamp;
    this.lid.rotation = -0.454 + 0.641 * shut - 0.114 * hop;
    this.chin.rotation = 0.091 - 0.148 * shut;
    this.gums.scale.y = 1 - 0.551 * shut;
    this.chin.updateLocalTransform();
    const p = this.chin.localTransform;
    const dx = p.tx + 48 * p.a + 65 * p.c,
      dy = p.ty + 48 * p.b + 65 * p.d;
    const swivel = lane === -1 ? turn : 0;
    const lean = -0.073 + 0.129 * shut + 0.099 * hop;
    const angle =
      dir * (lean + (Math.atan2(dx, dy) - lean) * swivel) + 4.2 * leave;
    const sx = dir * (0.851 + 0.108 * shut - 0.093 * hop);
    const sy = 0.87 - 0.047 * shut - 0.093 * hop;
    this.trap.scale.set(sx, sy);
    this.trap.rotation = angle;
    this.trap.position.set(
      this.biteX - dx * sx * Math.cos(angle) + dy * sy * Math.sin(angle),
      this.biteY - dx * sx * Math.sin(angle) - dy * sy * Math.cos(angle),
    );
  }

  /** The second lane gets the tongue while the first is inside the jaws. @hot */
  pose(f: FinaleFrame) {
    const at = plumbingBeat(f);
    const t = f.age - at;
    const strike = at === f.first ? 0 : at === f.second ? 1 : 2;
    this.chomp(f, t, strike);
    this.tongue.lick(f, this.biteX, this.biteY);
    pipeBurst(f, this.crumbs, strike, t, 139);
    const toss = ease.smoothstep((f.age - f.last - 0.083) / 0.648);
    const mark = f.aim(2);
    this.paper.visible = toss > 0 && f.held(2);
    this.paper.position.set(
      (mark?.x ?? 133) + 87 - 0.63 * f.w * toss,
      (mark?.y ?? f.floor - 51) -
        68 -
        (f.floor - 228) * 4 * toss * (1 - toss) -
        94 * toss,
    );
    this.paper.rotation = -7 * toss;
    this.paper.scale.set(0.478 * ease.outBack(toss * 3));
  }

  /** The teeth clamp the guest before the hinge drags it into the throat. @hot */
  override carry(
    guest: Sprite,
    f: FinaleFrame,
    x: number,
    y: number,
    u: number,
    at: number,
  ) {
    const other = f.aim(0, 1);
    const lick = at === f.first && other?.x === x && other.y === y;
    const t = f.age - at;
    const snap = ease.outQuad(u / 0.274);
    const chew = ease.smoothstep((t - (lick ? 0.178 : 0.067)) / 0.094);
    const tx = lick && t < 0.202 ? this.tongue.x : this.biteX;
    const ty = lick && t < 0.202 ? this.tongue.y : this.biteY;
    const k = lick && t >= 0 ? 1 : snap;
    guest.position.set(
      x + (tx - x) * k + (this.trap.x - tx) * chew * 0.72,
      y + (ty - y) * k + (this.trap.y - ty) * chew,
    );
    guest.scale.y *= 1 - 0.56 * ventImpulse(t, 0, 0.049, 0.144);
    guest.scale.x *= 1 + 0.24 * Math.sin(Math.PI * snap);
    guest.rotation = 0.52 * chew * Math.sign(x);
    guest.alpha *= 1 - ease.smoothstep((chew - 0.48) / 0.52);
  }
}
