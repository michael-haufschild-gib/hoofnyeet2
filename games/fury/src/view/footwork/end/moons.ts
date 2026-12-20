import { Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import {
  EndAct,
  endCel,
  type FinaleFrame,
  FinaleScatter,
  stageHinge,
} from './stage';

const HINGE = [
  [0, 181],
  [65, 181],
  [82, 195],
  [113, 195],
  [143, 193],
  [226, 200],
  [288, 207],
] as const;
const RADIUS = 63;

class Pendulum {
  private readonly rope;
  private readonly hand;
  private readonly moon;
  private readonly sign;

  constructor(art: FuryArt, layer: Container, sign: number) {
    this.sign = sign;
    this.rope = layer.addChild(new Graphics());
    this.rope.context.batchMode = 'batch';
    this.rope
      .moveTo(0, 0)
      .lineTo(0, 200)
      .stroke({ width: 10, color: 0x2f1325 });
    this.rope.moveTo(0, 0).lineTo(0, 200).stroke({ width: 6, color: 0xffbd50 });
    for (let i = 0; i < 12; i++)
      this.rope.moveTo(-3, 4 + i * 16).lineTo(3, 10 + i * 16);
    this.rope.stroke({ width: 3, color: 0x92432a });
    this.moon = endCel(
      art,
      layer,
      0,
      RADIUS * 2,
      sign < 0 ? 'west moon' : 'east moon',
    );
    this.moon.anchor.set(0.5, 0.5);
    this.moon.scale.x *= sign < 0 ? -1 : 1;
    this.hand = endCel(art, layer, 11, 72, 'conker referee');
    this.hand.anchor.set(0.55, 0.91);
    this.hand.scale.x *= -sign;
  }

  /** A hit takes the moon through bottom dead centre at full sideways velocity. @hot */
  swing(f: FinaleFrame, impact: number, entry: number) {
    const dt = f.age - impact;
    const handY = f.h * 0.166 - 141 * (1 - entry);
    const handX = this.sign * f.w * 0.33;
    const draw = Math.min(1, Math.abs(dt) * 3.6);
    const pull = dt < 0 ? 1 : -0.64;
    const angle =
      this.sign *
      pull *
      draw *
      ease.smoothstep((0.55 - Math.abs(dt)) / 0.25) *
      (0.48 + 0.14 * Math.cos(dt * 11));
    const reach = f.h * 0.337;
    const head = RADIUS * 0.73;
    const rise = reach * (1 - Math.cos(angle));
    const x = handX + Math.sin(angle) * Math.min(reach, 0.155 * f.w);
    const y = handY + reach - rise;
    const theta = Math.atan2(x - handX, y - handY);
    this.hand.position.set(handX, handY);
    this.hand.rotation = this.sign * 0.21 - theta * 0.45;
    this.rope.position.set(handX, handY);
    this.rope.rotation = -theta;
    this.rope.scale.y = (Math.hypot(x - handX, y - handY) - head) / 200;
    this.moon.position.set(
      x + this.sign * 4 * Math.cos(theta),
      y - this.sign * 4 * Math.sin(theta),
    );
    this.moon.rotation = -theta;
  }
}

/** A swinging skull bounces between moons. Its hinged mandible and the teeth recoil separately. */
export class LunarConkers extends EndAct {
  private readonly a;
  private readonly b;
  private readonly skull;
  private readonly jaw;
  private readonly debris;

  constructor(art: FuryArt) {
    super();
    this.a = new Pendulum(art, this.rear, -1);
    this.b = new Pendulum(art, this.rear, 1);
    this.skull = this.front.addChild(new Container({ label: 'conker skull' }));
    const enamel = art.stuntProp('LRXRR', 1);
    this.jaw = this.skull.addChild(
      stageHinge(enamel, 'loose jaw', HINGE, 'lower'),
    );
    this.jaw.pivot.set(-66, 44);
    this.skull.addChild(stageHinge(enamel, 'cranium', HINGE, 'upper'));
    this.debris = new FinaleScatter(art, this.front, [
      'tooth',
      'spark',
      'tooth',
      'eye',
      'spark',
      'bone',
      'spark',
    ]);
  }

  /** The skull lands on the next moon exactly on the downstroke, regardless of the previous camera. @hot */
  pose(f: FinaleFrame) {
    const { age, first, second, last } = f;
    const time = age - last;
    const entry = ease.outCubic(age / 0.31);
    this.rear.alpha = entry;
    this.a.swing(f, age < (first + last) * 0.5 ? first : last, entry);
    this.b.swing(f, second, entry);
    const back = age >= second;
    const turn = back ? 1 : -1;
    const falling = age < first;
    const impact = back ? second : first;
    const end = back ? last : second;
    const u = ease.linear((age - impact) / (end - impact));
    const depart = ease.outQuad(time / 0.72);
    const bounce = 4 * u * (1 - u);
    const distance = 0.33 * f.w - 101;
    const x = distance * turn * (1 - 2 * u);
    const y = f.h * 0.503 - 0.225 * f.h * bounce;
    const drop = ease.outQuad(age / first);
    this.skull.position.set(
      x * drop + f.w * 0.57 * depart,
      y - f.h * 0.63 * (1 - drop) - f.h * 0.28 * Math.sin(Math.PI * depart),
    );
    const hit = age >= last ? last : impact;
    const t = age - hit;
    const scale = (131 + 12 * bounce) / 288;
    this.skull.scale.set(scale);
    this.skull.rotation =
      turn * (0.44 * (1 - drop) + Math.PI * 2 * u) + 8.4 * depart;
    const flap = falling
      ? 0
      : ease.outCubic(t / 0.13) * (1 - ease.smoothstep((t - 0.16) / 0.23));
    this.jaw.position.set(-66, 44 + 13 * flap + depart * 90);
    this.jaw.rotation = 0.66 * flap + depart * 1.8;
    this.debris.fly(
      t,
      (back && time < 0 ? 1 : -1) * distance,
      f.h * 0.503,
      time < 0 ? 111 : 167,
    );
  }
}
