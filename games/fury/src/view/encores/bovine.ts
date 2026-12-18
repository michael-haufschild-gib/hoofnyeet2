import { Container, Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';
import { Encore } from './duet';

/** The muzzle of the milk cannon rides the end of the forward teat. */
class Milk {
  private readonly nozzle = new Container({ label: 'milk' });
  private readonly stream = new Graphics()
    .roundRect(-5, -9, 112, 18, 9)
    .fill(0x2c294b)
    .roundRect(-3, -7, 108, 14, 7)
    .fill(0x51b7eb)
    .roundRect(-2, -6, 106, 10, 5)
    .fill(0xfffdf1);
  private readonly spray = new Graphics()
    .moveTo(0, 0)
    .bezierCurveTo(16, -45, 49, -6, 101, -7)
    .stroke({ width: 8, color: 0x3584ac })
    .moveTo(0, 0)
    .bezierCurveTo(16, -45, 49, -6, 101, -7)
    .stroke({ width: 4, color: 0xfff9dc })
    .moveTo(0, 0)
    .bezierCurveTo(43, 5, 81, 41, 101, 7)
    .stroke({ width: 5, color: 0xb0ecff });
  private readonly bolt: Sprite;
  private readonly splash: Sprite;
  private readonly froth: Sprite[] = [];

  constructor(art: FuryArt, lane: Container) {
    lane.addChild(this.nozzle);
    this.nozzle.addChild(this.spray, this.stream);
    this.bolt = stuntProp(art, 'bovine', this.nozzle, 11, 104, 'live wire');
    this.bolt.anchor.set(0.58, 0.04);
    for (let i = 0; i < 4; i++) {
      this.froth.push(stuntProp(art, 'bovine', this.nozzle, 9, 38, 'foam'));
    }
    this.splash = stuntProp(art, 'bovine', lane, 8, 100, 'milk splash');
  }

  /** Every spurt starts at the moving udder and bursts at the enemy's height. @hot */
  fire(
    t: number,
    fromX: number,
    fromY: number,
    x: number,
    y: number,
    tap: number,
  ) {
    const dx = x - fromX;
    const dy = y - fromY;
    const length = Math.sqrt(dx * dx + dy * dy);
    const surge = ease.outQuad(t / 0.18);
    const flow = 0.48 + 0.53 * surge + 0.32 * tap;
    const ripple = Math.sin(43 * t);
    this.nozzle.position.set(fromX, fromY);
    this.nozzle.rotation = Math.atan2(dy, dx);
    this.stream.scale.set(length * 0.01, flow * 1.25 + 0.12 * ripple);
    this.spray.scale.set(length * 0.01, flow - 0.49 * ripple);
    // The painted lightning tip sits at (0.36, 0.96), offset from the top of its stem.
    const width = (42 + 7 * ripple) * flow;
    const offset = width * 0.22;
    const shaft = Math.sqrt(Math.max(0, length * length - offset * offset));
    this.bolt.rotation = -Math.atan2(shaft, -offset);
    this.bolt.setSize(width, shaft / 0.92);
    this.splash.position.set(x, y);
    this.splash.setSize(98 * flow, 82 + 14 * ripple + 26 * tap);
    this.splash.rotation = -0.11 - 0.18 * ripple;
    for (let i = 0; i < this.froth.length; i++) {
      const drop = this.froth[i];
      if (!drop) continue;
      const v = t * 5 + i * 0.25;
      const p = v - Math.floor(v);
      const arc = 4 * p * (1 - p);
      const side = i % 2 === 0 ? 1 : -1;
      drop.position.set(length * p, side * arc * (36 - 13 * p));
      drop.rotation = side * 4 * p;
      drop.setSize(16 + 44 * p, flow * (12 + 40 * p));
      drop.alpha = Math.min(1, arc * 3);
    }
  }
}

/** The first spray curdles, then the wheel bounces back up the bell of the trumpet. */
class Brass {
  private readonly horn: Sprite;
  private readonly bell: Sprite;
  private readonly notes: Sprite[] = [];
  private readonly cheese: Sprite;

  constructor(art: FuryArt, lane: Container) {
    this.horn = stuntProp(art, 'bovine', lane, 7, 75, 'trumpet');
    this.horn.anchor.set(0.1, 0.12);
    this.bell = stuntProp(art, 'bovine', lane, 9, 64, 'brass bell');
    for (let i = 0; i < 2; i++)
      this.notes.push(stuntProp(art, 'bovine', lane, 5, 43, 'blast'));
    this.cheese = stuntProp(art, 'bovine', lane, 10, 57, 'holy cheese');
  }

  /** Aim the mouthpiece at the lip through the recoil and the final blockage. @hot */
  pose(
    t: number,
    face: Container,
    x: number,
    y: number,
    tap: number,
    k: number,
  ) {
    const arc = ease.linear((t - 0.47) / 0.34);
    const lodge = ease.outQuad((t - 0.81) / 0.04);
    const jump = 4 * arc * (1 - arc);
    const pitch = -0.61 + 0.28 * Math.cos(t * 18) - 0.22 * tap + 0.72 * lodge;
    const lip = face.rotation;
    const vx = face.x + k * (7 * Math.cos(lip) - 18 * Math.sin(lip));
    const vy = face.y + k * (7 * Math.sin(lip) + 18 * Math.cos(lip));
    const size = k * (67 + 14 * tap - 9 * lodge);
    this.horn.position.set(vx, vy);
    this.horn.rotation = pitch;
    this.horn.setSize(size);
    const bx = vx + size * (0.66 * Math.cos(pitch) - 0.55 * Math.sin(pitch));
    const by = vy + size * (0.55 * Math.cos(pitch) + 0.66 * Math.sin(pitch));
    this.bell.position.set(bx, by);
    this.bell.rotation = 7 * t;
    this.bell.setSize(58 + 62 * lodge);
    this.bell.visible = lodge > 0;
    this.bell.alpha = 1 - ease.inQuad((t - 0.81) / 0.14);
    this.blow(t, pitch + 0.69, tap);
    const wheel = this.cheese;
    wheel.visible = arc > 0;
    wheel.position.set(
      x + (bx - x) * arc + jump * 20,
      y + (by - y) * arc - jump * 71,
    );
    wheel.rotation = arc * 6.2 + 0.3 * lodge;
    wheel.setSize((50 + 13 * jump) * ease.outCubic(arc * 4), 52 - 9 * lodge);
  }

  private blow(t: number, pitch: number, tap: number) {
    for (let i = 0; i < this.notes.length; i++) {
      const wave = this.notes[i];
      if (!wave) continue;
      const z = t * 3.35 + i * 0.5;
      const age = z - Math.floor(z);
      wave.visible = t < 0.73;
      wave.rotation = pitch + Math.PI / 2;
      const travel = age * 40;
      wave.position.set(
        this.bell.x + Math.cos(pitch) * travel,
        this.bell.y + Math.sin(pitch) * travel,
      );
      wave.setSize(29 + age * 41 + 8 * tap, 23 + 22 * age);
      wave.alpha = Math.sin(Math.PI * age) * ease.linear((0.73 - t) / 0.17);
    }
  }
}

class Heifer {
  private readonly lane: Container;
  private readonly ribs = new Container({ label: 'heifer' });
  private readonly face = new Container({ label: 'head' });
  private readonly near: Sprite;
  private readonly far: Sprite;
  private readonly leg: Sprite;
  private readonly boot: Sprite;
  private readonly belly: Sprite;
  private readonly udder: Sprite;
  private readonly quiet: Sprite;
  private readonly angry: Sprite;
  private readonly halo: Sprite;
  private readonly brass: Brass;
  private readonly milk: Milk;

  constructor(art: FuryArt, lane: Container) {
    this.lane = lane;
    this.milk = new Milk(art, lane);
    lane.addChild(this.ribs);
    const wear = (i: number, h: number, label: string) =>
      stuntProp(art, 'bovine', this.ribs, i, h, label);
    this.far = wear(4, 75, 'downstroke');
    this.far.scale.x *= -1;
    this.far.anchor.set(0.87, 0.81);
    this.far.position.set(22, -12);
    this.leg = wear(3, 58, 'hind');
    this.leg.anchor.set(0.57, 0.16);
    this.leg.position.set(-27, 3);
    this.boot = wear(3, 49, 'fore');
    this.boot.anchor.set(0.57, 0.16);
    this.boot.position.set(23, -2);
    this.belly = wear(0, 81, 'cowbell');
    this.near = wear(4, 82, 'upstroke');
    this.near.anchor.set(0.89, 0.81);
    this.near.position.set(-30, -6);
    this.udder = wear(6, 60, 'udder');
    this.udder.anchor.set(0.52, 0.22);
    this.udder.position.set(1, 15);
    lane.addChild(this.face);
    this.quiet = stuntProp(art, 'bovine', this.face, 1, 80, 'beatific');
    this.angry = stuntProp(art, 'bovine', this.face, 2, 80, 'dairy wrath');
    this.halo = stuntProp(art, 'bovine', this.face, 5, 60, 'halo');
    this.brass = new Brass(art, lane);
  }

  private flap(t: number, k: number, tap: number) {
    const beat = Math.sin(31 * t);
    const wing = 0.16 + 0.66 * beat + 0.37 * tap;
    this.near.rotation = wing;
    this.far.rotation = -wing + 0.29;
    this.far.setSize(73, 55 + 22 * beat);
    this.near.setSize(88 + 14 * tap, 69 + 15 * beat);
    this.belly.rotation = 0.16 * Math.sin(17 * t);
    this.boot.rotation = -0.82 + 0.31 * beat - 0.72 * tap;
    this.leg.rotation = 0.6 + 0.25 * Math.cos(24 * t) + 0.38 * tap;
    this.face.rotation = 0.14 * Math.sin(22 * t) - 0.17 * tap;
    this.face.scale.set(k);
    this.halo.position.set(-4, -39 - 3 * Math.sin(34 * t) + 6 * tap);
    this.halo.rotation = 0.21 * Math.cos(21 * t) - 0.42 * tap;
    this.angry.visible = (t > 0.18 && t < 0.79) || tap > 0.56;
    this.quiet.visible = !this.angry.visible;
  }

  /** A leg buck drives the hip back and squeezes a second pulse down that lane. @hot */
  pose(t: number, x: number, rise: number, tap: number) {
    const entry = ease.outCubic(t / 0.16);
    const exit = ease.inQuad((t - 0.87) / 0.13);
    const k = 0.58 + 0.42 * entry - 0.2 * exit;
    const cx = 106 + 0.14 * x - 9 * tap;
    const cy =
      -158 - 48 * (1 - entry) - 53 * exit + 7 * Math.cos(24 * t) - 6 * tap;
    const h = 54 + 6 * Math.sin(43 * t) - 10 * tap;
    const w = 57 + 16 * tap;
    this.lane.alpha = Math.min(1, 0.5 + 16 * t, (1 - t) * 14);
    this.ribs.position.set(cx, cy);
    this.ribs.scale.set(k);
    this.udder.setSize(w, h);
    this.face.position.set(
      cx + k * (13 + 5 * tap),
      cy - 31 * k + 3 * Math.cos(31 * t),
    );
    this.flap(t, k, tap);
    const teatX = cx + k * (1 + 0.19 * w);
    const teatY = cy + k * (15 + 0.55 * h);
    this.milk.fire(t, teatX, teatY, x, -42 - rise, tap);
    this.brass.pose(t, this.face, x, -42 - rise, tap, k);
  }
}

/** The heavenly brass section shoots lightning from exactly where the milk comes out. */
export class HolyCow extends Encore {
  constructor(decor: Container, art: FuryArt) {
    super(decor, art, 'holy cow', Heifer);
  }
}
