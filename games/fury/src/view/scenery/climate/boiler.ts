import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { stuntProp } from '../../gear/acts';
import { paintCycle } from '../paint-grid';
import { ventImpulse } from '../vents/marks';

/** The wool of the sheep trapped in the smog doubles as the curls on the factory exhaust. */
export function soot(
  art: FuryArt,
  layer: Container,
  size: number,
  ink: number,
) {
  const curl = stuntProp(art, 'paddock', layer, 0, size, 'soot');
  curl.tint = ink;
  return curl;
}

class Operator {
  readonly view = new Container({ label: 'night shift' });
  private readonly calm: Sprite;
  private readonly gasp: Sprite;
  private readonly laugh: Sprite;
  private readonly fist: Sprite;
  private readonly thumb: Sprite;
  private readonly alarm: Sprite;
  private readonly bust = new Container();

  constructor(art: FuryArt) {
    const role = this.bust;
    this.view.addChild(role);
    stuntProp(art, 'orbital', role, 4, 54, 'overalls').y = -14;
    this.calm = stuntProp(art, 'orbital', role, 0, 58, 'supervisor');
    this.gasp = stuntProp(art, 'orbital', role, 1, 59, 'gasp');
    this.laugh = stuntProp(art, 'orbital', role, 2, 58, 'relief');
    for (const head of [this.calm, this.gasp, this.laugh]) {
      head.scale.x *= -1;
      head.position.set(5, -51);
    }
    this.alarm = stuntProp(art, 'orbital', this.view, 7, 43, 'pressure switch');
    this.alarm.x = 35;
    this.fist = stuntProp(art, 'orbital', role, 5, 26, 'hammer');
    this.fist.scale.x *= -1;
    this.thumb = stuntProp(art, 'orbital', role, 6, 31, 'thumbs up');
    this.thumb.position.set(30, -34);
  }

  /** The emergency stop is always one hit behind. @hot */
  frame(time: number, jump: number, squeeze: number, done: boolean) {
    const duck = ventImpulse(jump, 0.14, 0.26, 0.5);
    const yelp = ventImpulse(jump, 0, 0.106, 0.255);
    const glance = Math.sin(3.2 * time);
    this.bust.y = 2.6 * glance + 7 * duck - 24 * yelp - 8 * squeeze;
    this.bust.rotation = 0.12 * duck - 0.35 * yelp - 0.08 * glance;
    this.gasp.visible = !done && (jump < 0.39 || squeeze > 0.54);
    this.calm.visible = !done && !this.gasp.visible;
    this.laugh.visible = done;
    this.fist.visible = !done;
    this.thumb.visible = done;
    this.thumb.rotation = 0.15 * glance;
    this.fist.position.set(30 - 8 * yelp, -29 - 9 * yelp + 10 * duck);
    this.fist.rotation = -0.53 + duck - 0.37 * yelp;
    this.alarm.y = 5 * duck;
  }
}

/** One steam piston, a riveted bell and a crew member working the emergency stop. */
export class Chimney {
  readonly view = new Container({ label: 'boiler' });
  readonly mouth = new Container({ label: 'exhaust' });
  private readonly worker;
  private readonly piston;
  private readonly pipe = new Container({ label: 'pressure' });
  private readonly plumes;
  private readonly lid;
  private readonly side: Side;
  private struck = -10;

  constructor(art: FuryArt, side: Side) {
    this.side = side;
    this.view.scale.x = -side;
    this.view.addChild(this.pipe);
    this.piston = stuntProp(art, 'workshop', this.pipe, 2, 81, 'piston');
    this.piston.anchor.y = 1;
    this.piston.y = -12;
    this.pipe.addChild(this.mouth);
    const bell = stuntProp(art, 'orbital', this.mouth, 9, 76, 'stack rim');
    bell.rotation = Math.PI;
    bell.y = 31;
    this.plumes = [0x695575, 0x998893, 0x514568, 0xa19895, 0x62576f].map(
      (ink) => soot(art, this.mouth, 50, ink),
    );
    this.lid = stuntProp(art, 'workshop', this.mouth, 4, 57, 'grate');
    this.lid.setSize(64, 31);
    this.worker = new Operator(art);
    this.worker.view.position.set(63, -13);
    this.view.addChild(this.worker.view);
    const tank = stuntProp(art, 'orbital', this.view, 8, 74, 'tank');
    tank.position.set(7, -17);
    const foot = stuntProp(art, 'workshop', this.view, 4, 72, 'drain');
    foot.position.set(42, 1);
    foot.setSize(104, 41);
  }

  /** Compress only the side that took an impact. @hot */
  kick(time: number) {
    this.struck = time;
  }

  /** Each curl rolls up from the rim, then disperses before it resets. @hot */
  private steam(time: number, pressure: number, blast: number, tier: number) {
    for (let i = 0; i < this.plumes.length; i++) {
      const cloud = this.plumes[i];
      if (!cloud) continue;
      const u = paintCycle(0.7 * time + this.side * 0.14 + 0.4 * i);
      cloud.visible = blast < 0 && (tier < 2 || i < 3);
      if (!cloud.visible) continue;
      const sweep = Math.sin(2.7 * time + 0.9 * i);
      const rise = 79 + 39 * pressure;
      cloud.position.set(9 * sweep + u * (16 + i * 4), -3 - u * rise);
      cloud.rotation = sweep * 0.26 + (i % 2) * 2.8;
      cloud.setSize(32 + u * 51, 26 + u * 49);
      cloud.alpha = 0.91 * (1 - ease.smoothstep((u - 0.48) / 0.52));
    }
  }

  /** The valves draw in together before a rush. The attacking side cocks further. @hot */
  frame(time: number, load: number, blast: number, tier: number) {
    const age = time - this.struck;
    const kick = ventImpulse(age, 0, 0.11, 0.43);
    const recoil = ventImpulse(age, 0.11, 0.23, 0.56);
    const pressure = load * (load * this.side > 0 ? 1 : 0.44);
    const press = Math.abs(pressure);
    const chug = Math.sin(time * 4.2 + this.side * 1.7);
    const buckle = ease.smoothstep((blast - 0.03) / 0.29);
    this.pipe.rotation =
      0.033 * chug - 0.19 * press + 0.15 * kick - 0.41 * buckle;
    this.mouth.y =
      -120 + chug * 6 + 24 * press + 17 * kick - 13 * recoil + 65 * buckle;
    this.piston.height = -this.mouth.y - 31;
    this.steam(time, press + kick, blast, tier);
    this.lid.visible = blast < 0.66;
    const flight = ease.linear(blast / 0.68);
    this.lid.x = -42 * flight;
    this.lid.y = 1 - 6 * kick - 4 * chug - 460 * flight * (1 - flight);
    this.lid.rotation = 0.09 * chug - 0.15 * kick + 10 * flight;
    this.worker.frame(
      time + this.side * 0.29,
      blast < 0 ? age : blast,
      press,
      blast > 0.51,
    );
  }
}
