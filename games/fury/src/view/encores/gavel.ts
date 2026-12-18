import { Container, Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { GAVEL } from '../../sim/combat/special';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';
import { laneDepth, laneRise } from '../players/runway';
import { Encore } from './duet';

function sleeve() {
  return new Graphics()
    .roundRect(-16, -15, 132, 30, 12)
    .fill(0x210b24)
    .poly([
      -13, -4, 1, -12, 56, -10, 79, -14, 107, -12, 112, -3, 103, 11, 76, 13, 52,
      10, 17, 13, -10, 8,
    ])
    .fill(0x502843)
    .poly([
      -13, -4, 2, -10, 58, -8, 81, -12, 109, -10, 94, -4, 32, -1, 23, -5, 28, 1,
      8, 5, -9, 4,
    ])
    .fill(0x804461)
    .poly([6, -8, 43, -7, 37, -5, 20, -4, 14, -6])
    .fill(0xb25b79)
    .poly([77, -14, 87, -15, 80, 1, 88, 13, 111, 12, 93, 15, 79, 15, 72, 5])
    .fill(0xe27f15)
    .poly([81, -12, 85, -12, 79, -1, 76, -4])
    .fill(0xffdf78);
}

/** The grip and head swing together. The elbow folds up behind the wrist on the way down. */
class Hammer {
  private readonly grip = new Container({ label: 'grip' });
  private readonly wood: Sprite;
  private readonly hand: Sprite;
  private readonly shoulder = sleeve();
  private readonly cuff = sleeve();
  private readonly sweep = new Graphics()
    .moveTo(-37, 21)
    .bezierCurveTo(-12, -92, 91, -127, 30, -184)
    .bezierCurveTo(115, -130, 45, -59, 39, 14)
    .fill(0xff9f14)
    .moveTo(-25, 21)
    .bezierCurveTo(-13, -87, 89, -123, 42, -164)
    .bezierCurveTo(98, -111, 10, -59, 12, 14)
    .fill(0xffdf63);

  constructor(art: FuryArt, lane: Container) {
    lane.addChild(this.sweep, this.shoulder, this.cuff, this.grip);
    this.hand = stuntProp(art, 'gavel', this.grip, 3, 84, 'bailiff');
    this.hand.anchor.set(0.49, 0.46);
    this.hand.scale.x *= -1;
    this.hand.rotation = 1.83;
    this.wood = stuntProp(art, 'gavel', this.grip, 4, 100, 'gavel sole');
    this.wood.anchor.set(0.5, 0.956);
  }

  /** Even a camera hitch must put the bottom of the drum flat against the block. @hot */
  swing(
    body: Container,
    x: number,
    floor: number,
    lift: number,
    size: number,
    tap: number,
    t: number,
  ) {
    const h = size * (1 - 0.18 * (1 - lift));
    const angle = lift * (-1.29 - 0.17 * Math.sin(26 * t) - 0.25 * tap);
    const high = body.y - 33 - 12 * tap;
    const low = floor - 11 - h * 0.456;
    const cx = x + (body.x + 89 + 9 * tap - x) * lift;
    const cy = low + (high - low) * lift;
    this.grip.position.set(cx, cy);
    this.grip.rotation = angle;
    this.wood.y = h * 0.456;
    this.wood.setSize(size, h);
    this.hand.position.set(-0.59 * size, 0);
    this.hand.setSize(size * 0.79);

    this.sweep.position.set(x, floor - 44);
    this.sweep.alpha = 3.1 * lift * (1 - lift);
    this.sweep.scale.set(0.6 + 0.35 * lift, 0.7 + 0.18 * lift);
    this.sleeve(body, cx, cy, angle, lift, size);
  }

  private sleeve(
    body: Container,
    cx: number,
    cy: number,
    angle: number,
    lift: number,
    size: number,
  ) {
    const palmX = -0.79 * size;
    const palmY = -0.24 * size;
    const shoulder = body.x + 21;
    const seam = body.y + 8;
    const dx =
      cx + palmX * Math.cos(angle) - palmY * Math.sin(angle) - shoulder;
    const dy = cy + palmY * Math.cos(angle) + palmX * Math.sin(angle) - seam;
    const ex = dx * 0.48 + 21 * (1 - lift);
    const ey = dy * 0.49 + 24 * lift;
    this.shoulder.position.set(shoulder, seam);
    this.shoulder.rotation = Math.atan2(ey, ex);
    this.shoulder.scale.x = Math.max(0.13, 0.01 * Math.sqrt(ex * ex + ey * ey));
    const foreX = dx - ex,
      foreY = dy - ey;
    this.cuff.position.set(shoulder + ex, seam + ey);
    this.cuff.rotation = Math.atan2(foreY, foreX);
    this.cuff.scale.x = Math.max(
      0.13,
      0.01 * Math.sqrt(foreX * foreX + foreY * foreY),
    );
  }
}

/** A flying writ serves the first charge and gets mashed into the scales of justice. */
class Warrant {
  private readonly plate: Sprite;
  private readonly bits: Sprite;
  private readonly star: Sprite;
  private readonly defendant = new Container({ label: 'defendant' });
  private readonly paper: Sprite;
  private readonly cuffs: Sprite;
  private readonly wings: Sprite;

  constructor(art: FuryArt, lane: Container) {
    this.star = stuntProp(art, 'gavel', lane, 8, 153, 'sentence');
    this.plate = stuntProp(art, 'gavel', lane, 5, 110, 'anvil');
    this.plate.anchor.set(0.5, 0.79);
    this.bits = stuntProp(art, 'gavel', lane, 6, 112, 'splinters');
    this.bits.anchor.set(0.5, 0.79);
    lane.addChild(this.defendant);
    this.wings = stuntProp(art, 'gavel', this.defendant, 9, 63, 'flight');
    this.wings.scale.x *= -1;
    this.wings.anchor.set(0.13, 0.52);
    this.paper = stuntProp(art, 'gavel', this.defendant, 11, 51, 'writ');
    this.cuffs = stuntProp(art, 'gavel', this.defendant, 7, 57, 'injustice');
  }

  /** The block buckles only once the impact has registered. @hot */
  ground(
    x: number,
    y: number,
    age: number,
    lift: number,
    size: number,
    span: number,
  ) {
    const crush = age >= 0 && age < 0.125;
    const scatter = ease.linear(age / 0.14);
    this.plate.visible = !crush;
    this.plate.position.set(x, y);
    this.plate.setSize(size, 43 + 19 * lift);
    this.plate.alpha = ease.outQuad((age - 0.12) / 0.044);
    this.bits.visible = crush;
    this.bits.position.set(x, y);
    const room = 2 * (span - x - 3);
    this.bits.setSize(
      Math.min(room, size * (1.12 + 0.6 * scatter)),
      56 - 24 * scatter,
    );
    this.bits.alpha = 1 - scatter * scatter;
    this.star.visible = crush;
    this.star.position.set(x, y - 44);
    const burst = (0.92 + 0.73 * ease.outQuad(scatter * 2)) * size;
    this.star.setSize(Math.min(room, burst), burst);
    this.star.rotation = 0.73 * scatter * ease.linear((room - burst) / size);
    this.star.alpha = 1 - ease.smoothstep((age - 0.026) / 0.099);
  }

  /** While the judge reloads the winged witness carries the hit front along the ground. @hot */
  serve(t: number, x: number, y: number, age: number, tap: number) {
    const issued = t < GAVEL[0][0];
    this.paper.visible = issued;
    this.cuffs.visible = !issued;
    const flap = Math.sin(55 * t);
    const fly = ease.outQuad(age / 0.09);
    this.defendant.position.set(x, y - 36 - 9 * flap - 13 * tap);
    this.defendant.rotation = 0.28 * flap + 0.46 * tap;
    this.defendant.scale.set(0.85 + 0.19 * fly + 0.14 * tap, 0.47 + 0.58 * fly);
    this.wings.rotation = 0.53 * flap;
    this.wings.position.set(-13, 0);
  }
}

class Magistrate {
  private readonly lane: Container;
  private readonly robe = new Container({ label: 'ermine' });
  private readonly grim: Sprite;
  private readonly shout: Sprite;
  private readonly order: Warrant;
  private readonly hammer: Hammer;
  private readonly wig: Sprite;
  private readonly wing: Sprite;

  constructor(art: FuryArt, lane: Container) {
    this.lane = lane;
    this.order = new Warrant(art, lane);
    lane.addChild(this.robe);
    this.wing = stuntProp(art, 'gavel', this.robe, 9, 77, 'flight risk');
    this.wing.scale.x *= -1;
    this.wing.anchor.set(0.15, 0.4);
    this.wing.position.set(-21, 2);
    stuntProp(art, 'gavel', this.robe, 0, 92, 'velvet');
    this.grim = stuntProp(art, 'gavel', this.robe, 1, 99, 'contempt');
    this.shout = stuntProp(art, 'gavel', this.robe, 2, 101, 'objection');
    this.hammer = new Hammer(art, lane);
    this.wig = stuntProp(art, 'gavel', lane, 10, 84, 'fugitive');
  }

  private bellow(t: number, x: number, lift: number, age: number, tap: number) {
    const bark = Math.max(tap, 1 - ease.outQuad(age / 0.14));
    const shake = Math.cos(t * 52) * bark;
    this.robe.position.set(
      Math.max(105, x - 108) - 5 * tap,
      -120 - 34 * lift + 6 * shake,
    );
    this.robe.rotation = 0.24 - 0.49 * lift + 0.09 * shake;
    this.robe.scale.set(1 + 0.13 * bark, 1 - 0.16 * bark + 0.08 * lift);
    this.wing.rotation = 0.41 + 0.51 * Math.sin(t * 37) + 0.23 * bark;
    this.shout.visible = bark > 0.31;
    this.grim.visible = !this.shout.visible;
    this.grim.position.set(1, -47 + 3 * Math.sin(t * 32));
    this.shout.position.set(7 + bark * 6, -51 + bark * 4);
    this.grim.rotation = 0.12 * lift;
    this.shout.rotation = -0.33 * bark;
  }

  /** The last defendant escapes by landing on the judge's face. @hot */
  private escape(t: number, x: number, floor: number) {
    const u = ease.linear((t - GAVEL[2][0]) / 0.125);
    const arc = 4 * u * (1 - u);
    const y = this.robe.y - 47;
    this.wig.visible = u > 0;
    this.wig.position.set(
      x + (this.robe.x - x) * u + 20 * arc,
      floor - 39 + (y - floor + 39) * u - 68 * arc,
    );
    this.wig.setSize(73 + 45 * u, 86 + 25 * u);
    this.wig.rotation = arc * 0.42 + u * this.robe.rotation;
  }

  /** Wind up from the previous contact and commit to the next one at its own tick. @hot */
  pose(t: number, x: number, rise: number, tap: number, span: number) {
    const count =
      Number(t >= GAVEL[0][0]) +
      Number(t >= GAVEL[1][0]) +
      Number(t >= GAVEL[2][0]);
    const last = GAVEL[count - 1];
    const next = GAVEL[count];
    const age = last ? t - last[0] : 0.2;
    const wind = ease.smoothstep((age - 0.042) / 0.132);
    const fall = next ? ease.inCubic((t - next[0] + 0.115) / 0.115) : 0;
    const lift = wind * (1 - fall);
    const depth = next ? laneDepth(span, next[1]) : 0;
    const ahead = next ? next[1] - depth : x;
    const edge = x + (ahead - x) * wind;
    const floor = next ? -rise + (rise - laneRise(depth)) * wind : -rise;
    const size = 92 + 9 * (count + wind) + 6 * tap;
    this.lane.alpha = Math.min(1, 0.62 + t * 14, (1 - t) * 17);
    this.bellow(t, edge, lift, age, tap);
    this.hammer.swing(this.robe, edge, floor, lift, size, tap, t);
    this.order.ground(
      age < 0.125 ? x : edge,
      age < 0.125 ? -rise : floor,
      age,
      lift,
      size,
      span,
    );
    this.order.serve(t, x, -rise, age, tap);
    this.escape(t, x, -rise);
  }
}

/** Two judges race up the lane, serving three increasingly violent sentences. */
export class Gavelanche extends Encore {
  constructor(decor: Container, art: FuryArt) {
    super(decor, art, 'gavelanche', Magistrate);
  }
}
