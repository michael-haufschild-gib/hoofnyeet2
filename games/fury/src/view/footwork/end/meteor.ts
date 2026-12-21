import { Container, Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { ventImpulse } from '../../scenery/vents/marks';
import {
  EndAct,
  endCel,
  type FinaleFrame,
  FinaleScatter,
  propEyes,
} from './stage';

class AshPoint {
  x = 0;
  y = 0;

  /** The near side of the meteor hits the mark. Its tail stays on the far side. @hot */
  aim(f: FinaleFrame, index: number, time: number, home: number) {
    const subject = f.aim(index);
    const reach = ease.smoothstep((f.age - time + 0.33) / 0.31);
    this.x = home + ((subject?.x ?? home) - home) * reach;
    const low = f.floor - 82;
    this.y = low + ((subject?.y ?? low) - low) * reach;
  }
}

class Rump {
  readonly view = new Container({ label: 'surprised dinosaur' });
  private readonly alarm;

  constructor(art: FuryArt) {
    endCel(art, this.view, 4, 219, 'last dinosaur');
    this.alarm = this.view.addChild(new Container({ label: 'rear view' }));
    this.alarm.position.set(46, 8);
    for (const [i, eye] of propEyes(art, this.alarm, 30).entries()) {
      const sign = i * 2 - 1;
      eye.position.set(14 * sign, 0);
      eye.rotation = sign * -0.33;
    }
    const frown = this.alarm.addChild(new Graphics());
    frown.context.batchMode = 'batch';
    frown
      .ellipse(3, 23, 10, 13)
      .fill(0x50252d)
      .stroke({ color: 0x251631, width: 4 });
    frown.ellipse(4, 29, 7, 4).fill(0xff8258);
  }

  /** Only the far end spots the ricochet coming back. @hot */
  brace(f: FinaleFrame, start: AshPoint, end: AshPoint) {
    const { w, h, age, first, second, last } = f;
    const tuck = ventImpulse(age, first - 0.23, first - 0.09, first);
    const spring = ventImpulse(age, first, first + 0.067, second);
    const duck = ventImpulse(age, last - 0.35, last - 0.122, last);
    const leave = ease.outQuad((age - last) / 0.64);
    const arrive = ease.outCubic(age / 0.24);
    const flip = end.x > 0 ? -1 : 1;
    const turn = ease.smoothstep((age - last + 0.31) / 0.26);
    const sign = 1 + (flip - 1) * turn;
    const bound = 4 * turn * (1 - turn);
    const transfer = end.x - start.x;
    const x = start.x + transfer * turn - 72 * sign;
    const y = start.y + (end.y - start.y) * turn - 10;
    this.view.position.set(
      x -
        188 * (1 - arrive) -
        36 * spring +
        16 * duck -
        w * 0.43 * leave * sign,
      y +
        23 * tuck -
        58 * spring +
        23 * duck -
        0.23 * h * Math.sin(Math.PI * leave) -
        bound * Math.min(0.32 * h, Math.abs(transfer) * 0.64),
    );
    this.view.scale.set(
      sign * (1 + 0.13 * tuck - 0.09 * spring),
      1 - 0.16 * tuck + 0.09 * spring,
    );
    this.view.rotation =
      -0.04 + 0.27 * tuck - 0.34 * spring + 0.37 * duck - 6.1 * leave;
    this.view.alpha = arrive * (1 - ease.smoothstep((leave - 0.7) / 0.3));
    this.alarm.visible = age >= second;
    this.alarm.scale.set(ease.outBack((age - second) / 0.19));
    this.alarm.rotation = 0.19 - 0.52 * duck;
  }
}

/** A backhanded asteroid return. The second serve cracks it into two incoming fireballs. */
export class CretaceousVolley extends EndAct {
  private readonly first = new AshPoint();
  private readonly second = new AshPoint();
  private readonly last = new AshPoint();
  private readonly rex;
  private readonly rock;
  private readonly chip;
  private readonly recoil;
  private readonly split;
  private readonly dust;
  private readonly sparks;

  constructor(art: FuryArt) {
    super();
    this.rex = new Rump(art);
    this.rear.addChild(this.rex.view);
    this.rock = endCel(art, this.front, 5, 155, 'angry meteor');
    this.chip = endCel(art, this.front, 5, 106, 'meteor twin');
    this.recoil = new FinaleScatter(art, this.front, [
      'spark',
      'spark',
      'eye',
      'spark',
      'spark',
    ]);
    this.split = new FinaleScatter(art, this.front, [
      'tooth',
      'spark',
      'bone',
      'spark',
      'eye',
      'spark',
      'spark',
      'tooth',
    ]);
    this.dust = new FinaleScatter(art, this.rear, [
      'spark',
      'spark',
      'tooth',
      'spark',
    ]);
    this.sparks = this.rear.addChild(new Graphics());
    this.sparks.context.batchMode = 'batch';
    this.sparks
      .moveTo(-36, 14)
      .lineTo(-17, -66)
      .lineTo(7, -24)
      .lineTo(17, -98)
      .lineTo(37, -37)
      .lineTo(61, -67)
      .lineTo(39, 15)
      .fill(0xff8b31)
      .stroke({ width: 6, join: 'round', color: 0x541c37 });
    this.sparks
      .poly([-13, 4, 0, -9, 11, -42, 26, -14, 41, -28, 23, 7])
      .fill(0xffed71);
  }

  /** A pair of joined parabolas keep both flybys locked to the two butt strikes. @hot */
  private flight(f: FinaleFrame) {
    const { age, w, h, first, second, last } = f;
    const a = this.first;
    const b = this.second;
    const c = this.last;
    const incoming = ease.inQuad(age / first);
    const outbound = ease.linear((age - first) / (second - first));
    const back = ease.linear((age - second) / (last - second));
    const opposite = c.x > 0;
    const edge = opposite ? -41 : 41;
    const x0 = a.x + 39;
    const x1 = b.x - 37;
    const x2 = c.x + edge;
    const x =
      0.63 * w * (1 - incoming) +
      x0 * incoming +
      (x1 - x0) * outbound +
      (x2 - x1) * back;
    const y =
      0.19 * h * (1 - incoming) +
      a.y * incoming +
      (b.y - a.y) * outbound +
      (c.y - b.y) * back;
    const arc = 4 * (outbound * (1 - outbound) + back * (1 - back));
    this.rock.position.set(x, y - 18 - h * 0.365 * arc);
    const turn =
      ease.smoothstep(outbound * 2) +
      (opposite ? 0 : ease.smoothstep(back * 2));
    this.rock.rotation = Math.PI * turn;
    this.rock.scale.set((155 + 37 * back) / 288);
    this.recoil.fly(f.held(0) ? age - first : -1, a.x, a.y, 140);
    this.dust.fly(f.held(1) ? age - second : -1, b.x, b.y, 101);
    this.split.fly(f.held(2) ? age - last : -1, c.x, c.y, 174);
  }

  /** The last shell cracks only on contact. Two fragments head down opposite lanes. @hot */
  private volley(f: FinaleFrame) {
    const age = f.age - f.last;
    const u = ease.outQuad(age / 0.5);
    this.chip.visible = age >= 0;
    this.sparks.visible = age >= 0 && age < 0.34;
    const twin = f.aim(2, 1);
    const x = twin?.x ?? this.last.x;
    const y = twin?.y ?? this.last.y;
    const direction = twin && x > this.last.x ? 1 : -1;
    this.sparks.position.set(this.last.x, this.last.y);
    this.sparks.scale.set(1.35 * ease.outBack(age / 0.1));
    this.sparks.alpha = 1 - ease.smoothstep((age - 0.13) / 0.21);
    const arc = 4 * u * (1 - u);
    this.chip.position.set(
      x + (direction * 0.59 * f.w - x) * u,
      y - 17 - arc * 0.195 * f.h,
    );
    this.chip.rotation = -3.5 * u;
    this.chip.scale.set(0.2 + 0.22 * ease.outCubic(age / 0.09));
    this.rock.x += (-direction * 0.59 * f.w - this.rock.x) * u;
    this.rock.y -= f.h * 0.25 * arc;
    this.rock.rotation += 5 * u;
    this.rock.alpha = this.chip.alpha = 1 - ease.smoothstep((u - 0.73) / 0.27);
  }

  /** @hot */
  pose(f: FinaleFrame) {
    this.first.aim(f, 0, f.first, -0.21 * f.w);
    this.second.aim(f, 1, f.second, 0.31 * f.w);
    this.last.aim(f, 2, f.last, -0.178 * f.w);
    this.rex.brace(f, this.first, this.last);
    this.flight(f);
    this.volley(f);
  }

  /** Like stones off deep water, each victim briefly flattens before climbing. @hot */
  override carry(
    guest: Sprite,
    f: FinaleFrame,
    x: number,
    y: number,
    u: number,
    at: number,
    place: number,
  ) {
    const hit = ease.outQuad(u / 0.08) - ease.outBack((u - 0.08) / 0.21);
    const dir = x < 0 ? -1 : 1;
    const rise = 4 * u * (1 - u);
    const climb = Math.min(y * 0.78, f.h * 0.49 + 11 * place);
    const distance = at === f.last ? 0.49 : 0.32;
    guest.position.set(
      x + (dir * f.w * distance - x) * u,
      y - rise * climb - 44 * u,
    );
    guest.scale.x *= 1 + 0.38 * hit;
    guest.scale.y *= 1 - 0.54 * hit;
    guest.rotation = dir * u * 9.3;
  }
}
