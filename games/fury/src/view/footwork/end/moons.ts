import { Container, Graphics, type Sprite } from 'pixi.js';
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

class ConkerStrike {
  x = 0;
  y = 0;
  time = 0;
  readonly sign;
  private readonly index;

  constructor(index: number) {
    this.index = index;
    this.sign = index === 1 ? 1 : -1;
  }

  /** Draw the swinging jaws to either side of the painted head before they meet. @hot */
  locate(f: FinaleFrame, time: number) {
    this.time = time;
    const lead = f.aim(this.index);
    const follow = ease.smoothstep((f.age - time + 0.33) / 0.31);
    const flank = this.sign * (0.33 * f.w - 50);
    const target = lead?.x ?? flank;
    const rest = f.floor - 86;
    this.x = flank + (target - flank) * follow;
    this.y = rest + ((lead?.y ?? rest) - rest) * follow;
  }
}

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
  swing(f: FinaleFrame, impact: ConkerStrike, entry: number) {
    const dt = f.age - impact.time;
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
    const arm = handX + Math.sin(angle) * Math.min(reach, 0.155 * f.w);
    const height = handY + reach - rise;
    const swing = 1 - ease.smoothstep(Math.abs(dt) / 0.33);
    const x = arm + (impact.x + this.sign * 44 - arm) * swing;
    const y = height + (impact.y - 16 - height) * swing;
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
  private readonly opener = new ConkerStrike(0);
  private readonly cross = new ConkerStrike(1);
  private readonly goalie = new ConkerStrike(2);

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

  /** @hot */
  pose(f: FinaleFrame) {
    const { age, first, second, last } = f;
    const arrival = ease.outCubic(age / 0.31);
    this.rear.alpha = arrival;
    this.opener.locate(f, first);
    this.cross.locate(f, second);
    this.goalie.locate(f, last);
    this.a.swing(
      f,
      age < (first + last) * 0.5 ? this.opener : this.goalie,
      arrival,
    );
    this.b.swing(f, this.cross, arrival);
    const begin = age < second ? this.opener : this.cross;
    const end = age < second ? this.cross : this.goalie;
    const u = ease.linear((age - begin.time) / (end.time - begin.time));
    const bounce = 4 * u * (1 - u);
    const drop = ease.outQuad(age / first);
    const depart = ease.outQuad((age - last) / 0.72);
    const x = begin.x + (end.x - begin.x) * u - 37 * begin.sign * (1 - 2 * u);
    const y = begin.y + (end.y - begin.y) * u - 39;
    this.skull.position.set(
      x * drop + f.w * 0.66 * depart,
      y -
        0.38 * f.h * bounce -
        f.h * 0.83 * (1 - drop) -
        0.42 * f.h * Math.sin(Math.PI * depart),
    );
    const stamp = age >= last ? end : begin;
    const t = age - stamp.time;
    this.skull.rotation =
      begin.sign * (0.44 * (1 - drop) + Math.PI * 2 * u) + 8.4 * depart;
    const squeeze = ease.outQuad(t / 0.055) - ease.outBack((t - 0.055) / 0.16);
    const scale = (131 + 12 * bounce) / 288;
    this.skull.scale.set(
      scale * (1 - 0.23 * squeeze),
      scale * (1 + 0.16 * squeeze),
    );
    const flap =
      ease.outCubic(t / 0.13) * (1 - ease.smoothstep((t - 0.16) / 0.23));
    this.jaw.position.set(-66, 44 + 13 * flap + depart * 90);
    this.jaw.rotation = 0.66 * flap + depart * 1.8;
    this.debris.fly(t, stamp.x, stamp.y - 15, age < last ? 111 : 167);
  }

  /** The jaws pinch before firing the guest over the same rope. @hot */
  override carry(
    guest: Sprite,
    f: FinaleFrame,
    x: number,
    y: number,
    u: number,
  ) {
    const squeeze = ease.outCubic(u / 0.09) - ease.outBack((u - 0.09) / 0.27);
    const speed = ease.linear((u - 0.065) / 0.935);
    const arc = 4 * speed * (1 - speed);
    const side = x < 0 ? -1 : 1;
    guest.position.set(
      x + (side * f.w * 0.51 - x) * speed + side * arc * 46,
      y - arc * Math.min(y * 0.8, 0.49 * f.h) - speed * 44,
    );
    guest.scale.x *= 1 - 0.55 * squeeze;
    guest.scale.y *= 1 + 0.28 * squeeze;
    guest.rotation = side * speed * 7.4;
  }
}
