import { Container, type Sprite } from 'pixi.js';
import { ease, type Tier } from '../../../../../../packages/core/src/index';
import { midwayArc, midwayAxle, midwayJoint } from './mechanism';
import type { MidwaySheet } from './pages';
import type { MidwayWreck } from './wreck';

const WASH = 7.46;

class Drum {
  private readonly back: Container;
  private readonly front: Container;
  private readonly egg: Sprite;
  private readonly glove: Sprite;
  private readonly other: Sprite;
  private readonly spray: Sprite;
  private readonly foam: Sprite;
  private readonly flecks: Sprite[] = [];

  constructor(stage: Container, art: MidwaySheet) {
    this.back = midwayAxle(stage, 881, 472, 69 / 51.5, 0, -4 / 51.5, 83 / 51.5);
    midwayJoint(this.back, art, 'crest', 0, 0, 51.5, 51.5);
    this.egg = midwayJoint(stage, art, 'egg', 881, 481, 42.5, 56.5);
    this.egg.scale.set(0.93);
    this.glove = midwayJoint(stage, art, 'hand', 0, 0, 35, 39);
    this.other = midwayJoint(stage, art, 'hand', 0, 0, 35, 39);
    this.other.label = 'second glove';
    this.front = midwayAxle(stage, 881, 472, 69 / 81, 0, -4 / 81, 83 / 81);
    midwayJoint(this.front, art, 'suds', 0, 0, 81, 81);
    this.spray = midwayJoint(this.front, art, 'spray', 48, -18, 21, 31);
    this.foam = midwayJoint(this.front, art, 'foam', 0, 0, 24, 24);
    for (let i = 0; i < 5; i++)
      this.flecks.push(midwayJoint(stage, art, 'wet', 0, 0, 8, 9));
    midwayJoint(stage, art, 'glint', 822, 402);
  }

  /** The glove comes up with the foam, sticks to the window and peels off fingers last. */
  private hand(t: number) {
    const reach = ease.outQuad((t - 2.46) / 0.46);
    const slap = midwayArc(t - 2.86, 0.44);
    const slide = ease.inQuad((t - 3.39) / 1.14);
    const peel = ease.smoothstep((t - 4.06) / 0.44);
    this.glove.visible = reach > 0 && peel < 1;
    this.glove.x = 878 + 14 * reach - 31 * slide;
    this.glove.y = 509 - 54 * reach + 57 * slide;
    this.glove.rotation = -1.1 + reach - 0.77 * peel + 0.19 * slap;
    this.glove.scale.set(
      reach * (1 + 0.22 * slap) * (1 - peel),
      reach * (1 - 0.11 * slap) * (1 - 0.71 * peel),
    );
    this.glove.skew.x = -0.34 * slide;
  }

  stick(w: MidwayWreck | null) {
    this.other.visible = false;
    if (!w) return;
    const l = w.left.pulse,
      r = w.right.pulse;
    const second = ease.outQuad((w.power - 0.23) * 3);
    const wobble = Math.sin(w.elapsed * 4.1);
    this.glove.visible = true;
    this.glove.x = w.mix(this.glove.x, 872 - 15 * second - 6 * l);
    this.glove.y = w.mix(this.glove.y, 468 + 4 * wobble - 13 * l);
    this.glove.rotation = w.mix(this.glove.rotation, -0.22 - 0.44 * l);
    this.glove.scale.set(
      w.mix(this.glove.scale.x, 0.74 + 0.13 * l),
      w.mix(this.glove.scale.y, 0.73 - 0.11 * l),
    );
    this.glove.skew.x *= 1 - w.entered;
    this.other.visible = second > 0;
    this.other.position.set(
      904 + 4 * r,
      503 - 36 * second - 11 * r - 4 * wobble,
    );
    this.other.rotation = 0.18 + 0.44 * r;
    this.other.scale.set(
      -second * (0.74 + 0.13 * r),
      second * (0.73 - 0.11 * r),
    );
    this.egg.rotation += 0.43 * w.swing;
    this.egg.y -= 7 * w.lift;
    this.front.rotation += 0.24 * w.swing;
  }

  private bubbles(t: number, tier: Tier) {
    for (let i = 0; i < this.flecks.length; i++) {
      const mark = this.flecks[i];
      if (!mark) continue;
      mark.visible = tier < 2 || i === 0;
      const u = (t * 1.53 + i * 0.2) % 1;
      const h = midwayArc(u, 1);
      mark.position.set(
        924 - (43 + 8 * i) * u,
        468 + 44 * u - (43 + 7 * i) * h,
      );
      mark.scale.set(h * (0.5 + i * 0.13));
      mark.rotation = 1.55 - u * 3;
    }
  }

  frame(time: number, wheel: number, tier: Tier) {
    const t = time % WASH;
    const stop = midwayArc(t - 2.13, 1.19);
    const recoil = midwayArc(t - 3.39, 0.94);
    const crest = Math.sin(wheel + 0.25);
    const lag = Math.sin(wheel - 0.69);
    this.egg.position.set(
      881 + 16 * lag + 5 * recoil,
      480 + 8 * crest - 21 * stop - 8 * lag * lag,
    );
    this.egg.rotation = 0.21 + 0.51 * lag + 1.41 * stop - 0.87 * recoil;
    this.front.rotation = 0.43 - 0.47 * crest + 1.05 * stop - 0.74 * recoil;
    this.back.rotation = wheel + 0.47;
    this.spray.rotation = -0.16 - 0.3 * crest;
    this.spray.scale.set(0.81 + 0.18 * crest, 0.61 + 0.41 * stop + 0.17 * lag);
    this.foam.position.set(-24 + 13 * crest, 39 + 7 * lag);
    this.foam.rotation = -0.31 * crest;
    this.foam.scale.set(0.79, 0.51 + 0.17 * crest);
    this.hand(t);
    this.bubbles(time, tier);
  }
}

/** Two coaxial rims turn behind the fixed intake. The wash reverses before the egg catches up. */
export class EggWash {
  readonly view = new Container({ label: 'The Egg Wash' });
  private readonly drum: Drum;
  private readonly rear: Container;
  private readonly rim: Container;
  private readonly jets: Sprite[] = [];

  constructor(art: MidwaySheet) {
    this.drum = new Drum(this.view, art);
    this.rear = midwayAxle(this.view, 1055, 502, 49 / 89, 0, 1 / 89, 93 / 89);
    midwayJoint(this.rear, art, 'paddle', 0, 0, 89, 89).tint = 0xc48f77;
    this.rim = midwayAxle(this.view, 1066, 502, 50 / 89, 0, 1 / 89, 94 / 89);
    midwayJoint(this.rim, art, 'paddle', 0, 0, 89, 89);
    midwayJoint(this.view, art, 'pipe', 1039, 384);
    for (let i = 0; i < 5; i++)
      this.jets.push(midwayJoint(this.view, art, 'stream', 0, 0, 12, 27));
  }

  /** A whole number of turns keeps both sides of the wheel continuous across washes. @hot */
  frame(time: number, tier: Tier, wreck: MidwayWreck | null) {
    const t = time % WASH;
    const reverse = ease.smoothstep((t - 1.79) / 1.97);
    const shift = wreck
      ? (wreck.right.travel - wreck.left.travel) * 0.32 - 0.51 * wreck.impact
      : 0;
    const wheel = 2 * Math.PI * ((t * 3) / WASH - reverse) + shift;
    this.rear.rotation = wheel;
    this.rim.rotation = wheel;
    this.drum.frame(time, wheel, tier);
    this.drum.stick(wreck);
    for (let i = 0; i < this.jets.length; i++) {
      const stream = this.jets[i];
      if (!stream) continue;
      stream.visible = tier < 2 || i < 3;
      const u = (time * 1.35 + i * 0.57) % 1;
      const fall = midwayArc(u, 1);
      stream.position.set(
        i % 2 === 0 ? 1334 + i * 2 : 1446 + i * 1.7,
        i % 2 === 0 ? 479 + 76 * u * u : 576 + 32 * u * u,
      );
      stream.scale.set(0.71 * fall, 0.86 * fall);
    }
  }
}
