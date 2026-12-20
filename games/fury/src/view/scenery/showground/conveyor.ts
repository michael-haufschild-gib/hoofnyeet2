import { Container, Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { RunningLink } from './link';
import { stuntProp } from '../../gear/acts';
import { midwayArc } from '../midway/mechanism';
import type { MidwayWreck } from '../midway/wreck';
import { ventImpulse } from '../vents/marks';

const FLAVOURS = [0, 1, 3, 0, 1, 0, 3, 1] as const;
const SWALLOW = 2.08;

function run(link: RunningLink, t: number, left: number, wheel: Container) {
  link.view.visible = t > 0.31 && t < SWALLOW + 0.39;
  if (!link.view.visible) return;
  const chase = ease.linear((t - 0.31) / (SWALLOW - 0.31));
  const stride = Math.sin(22 * t);
  const leap = ease.smoothstep((t - SWALLOW + 0.47) / 0.43);
  const bite = ease.inQuad((t - SWALLOW) / 0.39);
  const start = left - 85;
  const x = start + (wheel.x - 39 - start) * chase + 39 * bite;
  const y = 29 - 6 * Math.abs(stride);
  link.view.position.set(x, y + (wheel.y - y) * leap - 47 * midwayArc(leap, 1));
  link.view.rotation = 0.1 * stride - 0.35 * midwayArc(leap, 1);
  link.view.scale.set(1.13 * (1 - bite), 1 - 0.73 * bite);
  link.gallop(t, leap);
}

/** A body lodges head-first. The two pairs of legs still try to run opposite ways. */
class Filling {
  private readonly face;
  private readonly wool;
  private readonly feet: Sprite[] = [];

  constructor(view: Container, art: FuryArt) {
    for (let i = 0; i < 4; i++) {
      const leg = stuntProp(art, 'paddock', view, 2, 65, 'jammed hoof');
      leg.anchor.set(0.5, 0.13);
      this.feet.push(leg);
    }
    this.wool = stuntProp(art, 'paddock', view, 0, 87, 'plug');
    this.face = stuntProp(art, 'paddock', view, 3, 76, 'muffled bleat');
  }

  /** @hot */
  stuff(t: number, age: number, lift: number, wheel: Container) {
    const inwards = ease.inQuad(age / 0.346);
    const jam = ease.outBack((age - 0.315) / 0.192);
    const wait = ease.smoothstep((t - SWALLOW - 0.39) / 0.34);
    const x = (-145 + 35 * wait - wheel.x) * (1 - inwards);
    const y =
      (1 - inwards) * (69 - 38 * wait - wheel.y) - 66 * midwayArc(inwards, 1);
    const flail = Math.sin(t * 14.5);
    const size = Math.max(0.61 * wait, ease.smoothstep(age / 0.18));
    this.wool.position.set(x, y);
    this.wool.scale.set((0.59 - 0.2 * jam) * size, (0.56 - 0.09 * jam) * size);
    this.face.position.set(x + 26 * (1 - jam), y - 9 * (1 - jam) - 6 * lift);
    this.face.rotation = -0.4 * (1 - inwards) + 0.19 * flail;
    this.face.scale.set(0.46 * size + 0.08 * lift, 0.46 * size + 0.11 * jam);
    for (let i = 0; i < this.feet.length; i++) {
      const hoof = this.feet[i];
      if (!hoof) continue;
      const side = i < 2 ? -1 : 1;
      const pair = i % 2 ? 1 : -1;
      hoof.position.set(x + side * (19 + 17 * jam), y + 8 + pair * 8);
      hoof.rotation =
        -side * jam * 1.58 + pair * (0.53 + 0.29 * flail) + 0.19 * lift;
      hoof.scale.set(size * 0.47, size * (0.23 + 0.22 * jam));
    }
  }
}

/** A roll on the striped conveyor transfers loose sweets from the tray to the sticky rim. */
export class Conveyor {
  readonly wheel = new Container({ label: 'rolling doughnut' });
  private readonly eyes;
  private readonly alarm;
  private readonly glare;
  private readonly top;
  private readonly jaw;
  private readonly snack;
  private readonly filling;
  private readonly sweets: Sprite[] = [];
  private readonly motor: Sprite[] = [];

  constructor(view: Container, art: FuryArt) {
    const belt = new Sprite(art.rail('candy'));
    belt.anchor.set(0.5);
    belt.setSize(314, 22);
    belt.y = 82;
    view.addChild(belt);
    for (const sign of [-1, 1]) {
      const cap = stuntProp(art, 'wrecks', view, 0, 41, 'mint roller');
      cap.position.set(148 * sign, 84);
      this.motor.push(cap);
    }
    view.addChild(this.wheel);
    for (const cell of FLAVOURS) {
      this.sweets.push(
        stuntProp(art, 'wrecks', this.wheel, cell, 31, 'loose sweet'),
      );
    }
    stuntProp(art, 'sprinkles', this.wheel, 4, 142, 'glaze');
    this.top = stuntProp(art, 'sprinkles', this.wheel, 6, 70, 'upper teeth');
    this.jaw = stuntProp(art, 'sprinkles', this.wheel, 7, 75, 'lower teeth');
    this.eyes = stuntProp(art, 'sprinkles', this.wheel, 5, 92, 'sugar rush');
    this.alarm = art.cutout('sprinkles', 1);
    this.glare = this.eyes.texture;
    this.snack = new RunningLink(art);
    view.addChild(this.snack.view);
    this.filling = new Filling(this.wheel, art);
  }

  /** The other mouth swallows its fangs. Its eyes follow the act even on a rolling tyre. @hot */
  private wince(glance: number) {
    const p = Math.abs(glance);
    const { eyes, top, jaw, wheel } = this;
    const size = Math.abs(eyes.scale.x);
    if (p < 0.16 || p >= 0.84) {
      if (eyes.texture === this.glare) return;
      eyes.texture = this.glare;
      eyes.scale.set(size);
      top.scale.y = top.scale.x;
      jaw.scale.y = jaw.scale.x;
      return;
    }
    const tuck = ease.smoothstep(
      Math.min((p - 0.16) / 0.12, (0.84 - p) / 0.15),
    );
    const blink = ease.smoothstep(
      Math.min((p - 0.47) / 0.04, (0.66 - p) / 0.065),
    );
    const recoil = ventImpulse(p, 0.5, 0.597, 0.749);
    top.scale.y = top.scale.x * (1 - 0.72 * tuck);
    jaw.scale.y = jaw.scale.x * (1 - 0.74 * tuck);
    top.y += 8 * tuck;
    jaw.y -= 8 * tuck;
    const side = Math.sign(glance);
    const x = side * (18 * tuck - 31 * recoil);
    const y = -47 + 8 * tuck - 16 * recoil;
    const c = Math.cos(wheel.rotation);
    const s = Math.sin(wheel.rotation);
    if (eyes.texture !== this.alarm) eyes.texture = this.alarm;
    const roll = 1 - tuck;
    eyes.rotation =
      tuck === 1
        ? -wheel.rotation
        : eyes.rotation * roll + Math.atan2(-s * tuck, roll + c * tuck);
    eyes.position.set(
      eyes.x * roll + (x * c + y * s) * tuck,
      eyes.y * roll + (y * c - x * s) * tuck,
    );
    eyes.scale.set(-side * size, size * (1 - 0.9 * blink));
  }

  /** Before the first wreck the mouth only snaps at the departing lunch. @hot */
  roll(t: number, left: number, w: MidwayWreck | null, glance: number) {
    const age = w?.elapsed ?? -1;
    const jam = ease.smoothstep((age - 0.27) / 0.15);
    const catchUp = ventImpulse(t, SWALLOW - 0.36, SWALLOW, SWALLOW + 0.4);
    const chew = ventImpulse(t, SWALLOW + 0.29, SWALLOW + 0.42, SWALLOW + 0.66);
    const lift = (w?.lift ?? 0) * jam;
    const strike = ventImpulse(age, 0.308, 0.4, 0.84);
    const idle = 38 + 9 * Math.sin(t * 2.5);
    const wind = (w?.right.travel ?? 0) - (w?.left.travel ?? 0);
    const x = 68 * Math.sin(wind * 1.39) + 14 * (w?.swing ?? 0);
    this.wheel.x = idle + (x - idle) * (w?.entered ?? 0);
    this.wheel.y = 9 - 27 * strike - 21 * lift + 14 * chew;
    this.wheel.rotation =
      0.08 * Math.sin(t * 3.33) + (this.wheel.x * jam) / 68 + wind * 1.27;
    this.wheel.scale.set(1 + 0.12 * chew, 1 - 0.22 * chew);
    this.eyes.position.set(-6 * catchUp, -47 - 6 * strike + 6 * chew);
    this.eyes.rotation = 0.13 * Math.sin(t * 4.8);
    const part = 19 * catchUp + 8 * jam;
    this.top.y = -10 - part - 2 * Math.sin(t * 7);
    this.jaw.y = 13 + part;
    this.wince(glance);
    run(this.snack, t, left, this.wheel);
    this.filling.stuff(t, age, lift, this.wheel);
    for (const roller of this.motor) roller.rotation = -t * 2.37 - wind;
  }

  /** The unclaimed wrappers keep their place on the belt while the wheel turns. @hot */
  coat(w: MidwayWreck | null, load: number) {
    const turn = this.wheel.rotation;
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const collected =
      (w?.left.travel ?? 0) + (w?.right.travel ?? 0) + (w?.entered ?? 0);
    for (let i = 0; i < this.sweets.length; i++) {
      const sweet = this.sweets[i];
      if (!sweet) continue;
      const sign = i % 2 ? 1 : -1;
      const travel = Math.max(ease.smoothstep(collected - i), load);
      const x = sign * (79 + 16 * Math.floor(i * 0.5)) - this.wheel.x;
      const y = 57 - (i % 3) * 6 - this.wheel.y;
      const phase = i * 2.4 + 0.22;
      const rest = 1 - travel;
      sweet.position.set(
        (rest * (x * c + y * s)) / this.wheel.scale.x +
          68 * Math.cos(phase) * travel,
        (rest * (y * c - x * s)) / this.wheel.scale.y +
          68 * Math.sin(phase) * travel -
          29 * midwayArc(travel, 1),
      );
      sweet.rotation = -turn * rest + phase * travel;
    }
  }
}
