import { Container, Graphics, Point, Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { stuntProp } from '../../gear/acts';
import { Debris } from '../../openers/debris';
import { costumePath } from '../../players/program';
import { midwayArc } from '../midway/mechanism';
import type { MidwayWreck } from '../midway/wreck';
import type { RidgeFrame } from '../showground/ridge';
import { Drumstick } from './drumstick';
import { ventImpulse } from '../vents/marks';

const SPLASH = 0.5;
const BREATH = 2.27;
const TURN = 2 * Math.PI;

function pebbles(layer: Container, art: FuryArt) {
  const spit = new Debris(layer);
  for (let i = 0; i < 6; i++) {
    const dust = art.common(i % 2 ? 'carnage/droplet' : 'sprites/bone');
    spit.toss(
      dust,
      'hot fossil',
      i * 0.017,
      0.42 + i * 0.044,
      16 + (i % 3) * 6,
      -165 + i * 43,
      -355 + i * 18,
      377 - i * 13,
      (i % 2 ? -9 : 8) + i,
    );
  }
  return spit;
}

class Caldera {
  readonly view = new Container({ label: 'pork volcano' });
  readonly lip: Sprite;
  private readonly shadow;
  readonly spit;
  constructor(layer: Container, art: FuryArt) {
    this.shadow = layer.addChild(
      new Graphics()
        .ellipse(0, 99, 68, 7)
        .fill({ color: 0x300e19, alpha: 0.42 }),
    );
    layer.addChild(this.view);
    const cone = stuntProp(art, 'lastbell', this.view, 0, 144, 'crater');
    cone.anchor.set(78 / 144, 58 / 144);
    this.lip = new Sprite(art.frame(costumePath('lastbell'), 0, 58, 144, 86));
    this.lip.anchor.set(78 / 144, 0);
    this.spit = pebbles(layer, art);
  }
  /** The front third of the cone hides the unlucky pig. Its rim and the back wall share one hinge. @hot */
  rumble(t: number, stage: RidgeFrame, w: MidwayWreck | null, blast: number) {
    const arrival = ventImpulse(
      w?.elapsed ?? -1,
      SPLASH - 0.04,
      SPLASH + 0.055,
      SPLASH + 0.29,
    );
    const suck = ventImpulse(blast, -0.48, -0.08, 0.01);
    const pop = ventImpulse(blast, -0.08, 0.07, 0.38);
    const h = w?.lift ?? 0;
    const load = arrival * 0.27 + 0.14 * suck + 0.066 * h - 0.24 * pop;
    const tilt =
      0.027 * Math.sin(t * 2.1) + (w?.swing ?? 0) * 0.044 + pop * 0.15;
    const size = 0.86;
    const x = stage.right - 78;
    const y = 103 - 72 * (1 - load);
    this.shadow.x = x;
    this.view.position.set(x, y);
    this.view.scale.set(size * (1 + load), size * (1 - load));
    this.view.rotation = tilt;
    this.lip.position.set(x, y);
    this.lip.scale.copyFrom(this.view.scale);
    this.lip.rotation = tilt;
    this.spit.update(blast, x, y);
  }
}

/** One plugged volcano. The same snout pokes out of the cone and then rides the rib cage. */
export class BoneQuake {
  readonly actor = 'boar';
  readonly ridge = new Container({ label: 'fossil ridge' });
  private readonly stage;
  private readonly pit;
  private readonly ribs;
  private readonly legs;
  private readonly head;
  private readonly landing = new Point();
  private readonly print;
  private exit: number | null = null;

  constructor(stage: RidgeFrame, art: FuryArt) {
    this.stage = stage;
    this.print = this.ridge.addChild(
      new Graphics()
        .ellipse(-23, 98, 102, 7)
        .fill({ color: 0x301124, alpha: 0.4 }),
    );
    this.pit = new Caldera(this.ridge, art);
    this.legs = [0, 1].map((i) => new Drumstick(this.ridge, art, i));
    this.ribs = stuntProp(art, 'lastbell', this.ridge, 2, 185, 'sneeze cage');
    this.legs.push(
      new Drumstick(this.ridge, art, 2),
      new Drumstick(this.ridge, art, 3),
    );
    this.head = stuntProp(art, 'lastbell', this.ridge, 1, 61, 'pork plug');
    this.ridge.addChild(this.pit.lip);
  }

  /** Boar and fossil take a bow separately, even if the second boss survives. */
  finish(seconds: number) {
    this.exit ??= seconds;
    return 0.155;
  }

  /** An early kick loads the snout without skipping the wind-up or the leg landings. @hot */
  private plug(w: MidwayWreck, blast: number) {
    const age = w.elapsed;
    const k = ease.linear(age / SPLASH);
    const jam = ease.outCubic((age - SPLASH) / 0.09);
    const pop = ventImpulse(blast, -0.38, -0.04, 0.08);
    const { x, y } = this.pit.view;
    const arc = midwayArc(k, 1);
    this.head.position.set(
      x + 118 * (1 - k),
      y + 75 - 96 * k + 33 * jam - arc * 71 - pop * 12 - w.lift * 6,
    );
    this.head.rotation =
      (k - 1) * Math.PI + w.swing * 0.22 + 0.055 * Math.sin(age * 17) * pop;
    this.head.scale.set(
      (65 + 19 * pop - 16 * jam) / 144,
      (62 - 14 * pop + 18 * arc) / 144,
    );
  }

  /** @hot */
  private skeleton(t: number, w: MidwayWreck, blast: number, roar: number) {
    const { x, y } = this.pit.view;
    const sky = Math.min(191, -this.stage.roof - 36);
    const aim =
      this.stage.right -
      Math.min(234, (this.stage.right - this.stage.left) * 0.316) +
      w.swing * 9;
    this.print.x = aim;
    const phase = 6.6 * t + (w.left.travel + w.right.travel) * 1.2;
    const load = ventImpulse(blast, 0.75, 0.84, 1.09);
    const beat = ventImpulse(roar, 0, 0.11, 0.31);
    const tangle = 0.09 * w.swing + 0.098 * Math.sin(phase) - 0.24 * beat;
    const bob = 2 * Math.sin(phase * 2) - 11 * w.lift + 8 * load;
    const k = ease.linear(blast / 0.82);
    const rib = this.ribs;
    this.landing.set(aim, 29 + bob);
    rib.position.set(
      x + (aim - x) * k,
      y + (this.landing.y - y) * k - sky * midwayArc(k, 1),
    );
    rib.rotation = tangle * k + TURN * (1 - k);
    rib.scale.set(
      (26 + 159 * k + 12 * load) / 144,
      (24 + 161 * k - 25 * load) / 144,
    );
    for (const leg of this.legs)
      leg.gallop(
        this.landing,
        tangle,
        this.pit.view,
        blast,
        phase,
        w.lift,
        sky,
      );
    const p = ease.linear((blast - 0.05) / 0.84);
    const flip = ease.linear((roar - 0.06) / 0.57);
    const toss = midwayArc(flip, 1);
    const hop = midwayArc(p, 1);
    const snap = ventImpulse(blast, 0.86, 0.922, 1.21);
    this.head.position.set(
      x + (aim - 91 - x - 22 * hop) * p,
      y +
        (this.landing.y - 89 * Math.sin(tangle) - y) * p -
        1.13 * sky * hop -
        78 * toss -
        9 * w.lift,
    );
    this.head.rotation = Math.PI * p + tangle * p + flip * TURN - 0.21 * snap;
    this.head.scale.set(
      (49 + 15 * hop - 14 * snap + 15 * toss) / 144,
      (62 - 13 * p + 14 * snap) / 144,
    );
  }

  /** @hot */
  frame(t: number, w: MidwayWreck | null, seconds: number) {
    const blast = w
      ? w.elapsed -
        BREATH +
        Math.min(0.76, 0.14 * (w.left.travel + w.right.travel))
      : -2;
    this.pit.rumble(t, this.stage, w, blast);
    this.head.visible = w !== null;
    this.ribs.visible = blast >= 0;
    this.print.visible = blast > 0.69;
    if (blast < 0) {
      for (const leg of this.legs) leg.leg.visible = false;
      if (w) this.plug(w, blast);
      return;
    }
    const roar = this.exit === null ? -1 : seconds - this.exit;
    if (w) this.skeleton(t, w, blast, roar);
  }
}
