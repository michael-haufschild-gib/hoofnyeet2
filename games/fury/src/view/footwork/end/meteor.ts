import { Container, Graphics } from 'pixi.js';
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
  brace(f: FinaleFrame) {
    const { w, h, age, first, second, last } = f;
    const tuck = ventImpulse(age, first - 0.23, first - 0.09, first);
    const spring = ventImpulse(age, first, first + 0.067, second);
    const shuffle = ease.smoothstep((age - second) / (last - second));
    const duck = ventImpulse(age, last - 0.35, last - 0.122, last);
    const leave = ease.outQuad((age - last) / 0.64);
    const arrive = ease.outCubic(age / 0.24);
    this.view.position.set(
      w * (-0.245 + 0.095 * shuffle) -
        188 * (1 - arrive) -
        36 * spring +
        16 * duck -
        w * 0.34 * leave,
      h * 0.488 +
        29 * tuck -
        24 * spring +
        25 * duck -
        0.185 * h * Math.sin(Math.PI * leave),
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
    const x0 = -0.245 * w + 144;
    const x1 = 0.338 * w;
    const x2 = -0.15 * w + 153;
    const incoming = ease.inQuad(age / first);
    const outbound = ease.linear((age - first) / (second - first));
    const returnTrip = ease.linear((age - second) / (last - second));
    const x =
      0.58 * w * (1 - incoming) +
      x0 * incoming +
      (x1 - x0) * outbound +
      (x2 - x1) * returnTrip;
    const arc = outbound * (1 - outbound) + returnTrip * (1 - returnTrip);
    this.rock.position.set(x, h * (0.227 + 0.295 * incoming - 0.57 * arc));
    this.rock.rotation =
      Math.PI *
      (ease.smoothstep(outbound * 2) + ease.smoothstep(returnTrip * 2));
    this.rock.scale.set((155 + 37 * returnTrip) / 288);
    this.recoil.fly(age - first, x0 - 42, h * 0.506, 140);
    this.dust.fly(age - second, x1, h * 0.491, 107);
    this.split.fly(age - last, x2 - 46, h * 0.51, 174);
  }

  /** The last shell cracks only on contact. Two fragments head down opposite lanes. @hot */
  private volley(f: FinaleFrame) {
    const age = f.age - f.last;
    const u = ease.outQuad(age / 0.5);
    this.chip.visible = age >= 0;
    this.sparks.visible = age >= 0 && age < 0.34;
    this.sparks.position.set(this.rock.x - 65, this.rock.y);
    this.sparks.scale.set(1.35 * ease.outBack(age / 0.1));
    this.sparks.alpha = 1 - ease.smoothstep((age - 0.13) / 0.21);
    this.chip.position.set(
      this.rock.x + (-0.474 * f.w - this.rock.x) * u,
      this.rock.y + f.h * (0.15 * u - 0.39 * u * (1 - u)),
    );
    this.chip.rotation = -3.5 * u;
    this.chip.scale.set(0.39 * ease.outCubic(age / 0.09));
    this.rock.x += (0.494 * f.w - this.rock.x) * u;
    this.rock.y += f.h * (0.058 * u - 0.57 * u * (1 - u));
    this.rock.rotation += 5 * u;
    this.rock.alpha = this.chip.alpha = 1 - ease.smoothstep((u - 0.73) / 0.27);
  }

  /** @hot */
  pose(f: FinaleFrame) {
    this.rex.brace(f);
    this.flight(f);
    this.volley(f);
  }
}
