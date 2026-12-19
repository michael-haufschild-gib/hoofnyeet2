import { Container, Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Blows } from '../players/impact';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';
import { Encore } from './duet';
import { FORECAST } from '../../sim/types/special';
import { ScorchedEarth, WeatherBeam } from './transmission';
import { ButtonPecker, WeatherDesk } from './weather-desk';

/** All three rays share one lens. The red glass itself is the pivot of the moving bus. */
class Satellite {
  readonly lens = new Container({ label: 'emitter' });
  private readonly starboard: Sprite;
  readonly port: Sprite;
  private readonly dish: Sprite;
  private readonly coil = new Graphics()
    .ellipse(0, 0, 14, 5)
    .fill(0xfe483d)
    .ellipse(0, 0, 10, 3)
    .fill(0xffdd48)
    .ellipse(0, 0, 5, 2)
    .fill(0xffffd7);
  private readonly alarm = new Graphics()
    .ellipse(0, 0, 15, 7)
    .stroke({ width: 2.7, color: 0xf42439 })
    .ellipse(0, 0, 13, 6)
    .stroke({ width: 1.3, color: 0xffda67 });

  constructor(art: FuryArt, layer: Container) {
    const mount = (i: number, h: number, name: string) =>
      stuntProp(art, 'orbital', this.lens, i, h, name);
    layer.addChild(this.lens);
    this.starboard = mount(5, 58, 'starboard array');
    this.port = mount(5, 58, 'port array');
    this.starboard.anchor.set(0.043, 0.5);
    this.port.anchor.set(0.043, 0.5);
    this.starboard.position.set(24, -21);
    this.port.position.set(-24, -21);
    this.dish = mount(6, 30, 'weather dish');
    this.dish.anchor.set(0.76, 0.82);
    this.dish.position.set(12, -38);
    this.dish.scale.x *= -1;
    mount(4, 60, 'weather satellite').anchor.set(71 / 144, 121 / 144);
    this.lens.addChild(this.alarm, this.coil);
  }

  private hinges(t: number, pressure: number, left: number, right: number) {
    const unfold = ease.outBack(t / 0.154);
    const roll = Math.sin(t * 22);
    const bend = (1 - unfold) * 1.14 - pressure * 0.52;
    this.port.rotation = bend - 0.08 * roll - 0.27 * left;
    this.starboard.rotation = -bend + 0.06 * roll + 0.27 * right;
    this.port.setSize(32 + 26 * unfold, 45 + 11 * roll + 7 * left);
    this.port.scale.x = -Math.abs(this.port.scale.x);
    this.starboard.setSize(32 + 26 * unfold, 45 - 11 * roll + 7 * right);
    this.dish.rotation = 0.62 * roll + 0.4 * pressure;
  }

  /** Recoil changes the firing point before either beam gets aimed. @hot */
  pose(t: number, above: number, left: number, right: number, wide: number) {
    const enter = ease.outBack(t / 0.182);
    const fire = ease.outQuad((t - FORECAST.fire) / 0.04);
    const load = ease.outQuad((t - FORECAST.peck) / 0.102);
    const shock = ease.outQuad((t - FORECAST.split) / 0.043);
    const pressure =
      fire * (1 - ease.smoothstep((t - 0.383) / 0.121)) +
      shock * (1 - ease.smoothstep((t - 0.568) / 0.136));
    const exit = ease.inQuad((t - 0.9) / 0.1);
    const yaw = Math.sin(14 * t);
    const lens = this.lens;
    lens.position.set(
      9 * yaw + 6 * (left - right) - 22 * wide,
      -above +
        55 +
        20 * ease.smoothstep((t - 0.641) / 0.118) -
        5 * pressure +
        3 * Math.cos(25 * t) -
        42 * (1 - enter) -
        38 * exit,
    );
    lens.rotation = 0.12 * yaw + 0.083 * (left - right) + 0.23 * pressure;
    const scale = 1 - 0.31 * wide;
    const size = 0.83 + 0.17 * enter;
    lens.scale.set(scale * size, scale * (size - 0.084 * pressure));
    lens.alpha = Math.max(left, right, ease.linear(t / 0.058)) * (1 - exit);
    this.hinges(t, pressure, left, right);
    this.coil.scale.set(
      load * (0.66 + 0.32 * fire),
      load * (0.97 + 0.24 * pressure),
    );
    const alarm = ease.outQuad((t - FORECAST.peck) / 0.144);
    this.alarm.visible = alarm > 0 && alarm < 1;
    this.alarm.alpha = 1 - alarm;
    this.alarm.scale.set(1 + 1.95 * alarm);
  }
}

function fissure() {
  return new Graphics()
    .poly([
      -62, -19, -24, -14, -43, -63, -13, -34, 4, -78, 13, -33, 35, -50, 25, -18,
      68, -27, 39, -3, 78, 13, 31, 18, 52, 48, 16, 32, 0, 67, -11, 19, -51, 44,
      -33, 12, -73, 8, -31, -6,
    ])
    .fill(0xe62e24)
    .stroke({ width: 3, color: 0x5e152e })
    .poly([
      -33, 3, -12, -7, -28, -32, -5, -16, 2, -58, 10, -14, 28, -34, 16, -9, 44,
      -15, 22, 2, 49, 14, 14, 13, 24, 42, 6, 28, -7, 48, -11, 18, -31, 26, -22,
      11,
    ])
    .fill(0xffb116)
    .ellipse(0, 0, 17, 27)
    .fill(0xfff9ab);
}

function magma() {
  return new Graphics()
    .poly([-4, -5, 3, -6, 6, -1, 2, 4, -3, 2])
    .fill(0xe86518)
    .stroke({ width: 1.4, color: 0x35132b })
    .poly([-3, -4, 1, -5, 0, -1, -2, 0])
    .fill(0xffec7a);
}

/** A cross-shot from the same lens cooks the egg. The two halves make room for one guilty chick. */
class BadEgg {
  readonly world = new Container({ label: 'earth' });
  private readonly full: Sprite;
  private readonly west: Sprite;
  private readonly east: Sprite;
  private readonly burst = fissure();
  private readonly shards: Graphics[] = [];
  private readonly laser: WeatherBeam;

  constructor(art: FuryArt, layer: Container) {
    this.laser = new WeatherBeam(layer);
    this.laser.view.label = 'cross-shot';
    layer.addChild(this.world);
    this.world.addChild(this.burst);
    this.full = stuntProp(art, 'orbital', this.world, 8, 116, 'angry planet');
    this.west = stuntProp(art, 'orbital', this.world, 9, 116, 'west');
    this.east = stuntProp(art, 'orbital', this.world, 10, 116, 'east');
    this.west.anchor.set(0.615, 0.5);
    this.east.anchor.set(0.385, 0.5);
    for (let i = 0; i < 7; i++) {
      const fragment = magma();
      this.world.addChild(fragment);
      this.shards.push(fragment);
    }
  }

  private split(t: number, age: number, tap: number) {
    const crack = ease.outBack(age / 0.191);
    const bounce = Math.sin(age * 34);
    const fall = ease.inQuad((t - 0.748) / 0.252);
    const gap = crack * (41 + 4 * bounce + 3 * tap);
    this.west.position.set(-gap, crack * (9 + 7 * bounce + 39 * fall));
    this.east.position.set(gap, crack * (-6 - 9 * bounce + 75 * fall));
    this.west.rotation =
      -crack * (0.54 + 0.2 * tap + 0.18 * bounce + 0.41 * fall);
    this.east.rotation = crack * (0.63 + 0.22 * bounce + 0.72 * fall);
    const flame = ease.outQuad(age / 0.153);
    this.burst.visible = flame > 0 && flame < 1;
    this.burst.rotation = 0.42 * flame;
    this.burst.scale.set(1.38 * flame);
    this.burst.alpha = 1 - ease.smoothstep((age - 0.068) / 0.085);
  }

  private scatter(age: number, span: number) {
    const room = span + this.world.x - 15;
    for (let i = 0; i < this.shards.length; i++) {
      const fragment = this.shards[i];
      if (!fragment) continue;
      const p = ease.linear((age - i * 0.009) / 0.316);
      const side = i % 2 === 0 ? 1 : -1;
      const high = 53 + (i % 4) * 15;
      const dx = Math.min(room, 53 + 11 * i);
      fragment.position.set(side * dx * p, 42 * p - 4 * p * (1 - p) * high);
      fragment.rotation = side * (p * 7 + i);
      fragment.scale.set((0.74 + (i % 3) * 0.22) * ease.outQuad(p * 6));
      fragment.visible = p > 0 && p < 1;
      fragment.alpha = 1 - ease.smoothstep((p - 0.74) / 0.26);
    }
  }

  /** Align the fissure with the third ray at the instant the outward sweep peaks. @hot */
  pose(
    t: number,
    x: number,
    y: number,
    span: number,
    tap: number,
    source: Container,
    scale: number,
  ) {
    const age = t - FORECAST.split;
    const arrive = ease.outBack(t / 0.16);
    const thud =
      ease.outQuad((t - 0.42) / 0.08) * (1 - ease.outQuad(age / 0.064));
    const recoil =
      ease.outQuad(age / 0.052) * (1 - ease.smoothstep((t - 0.58) / 0.15));
    const bob = Math.cos(22 * t);
    const escape = ease.inQuad((t - 0.852) / 0.148);
    this.world.position.set(
      x + 4 * bob - 12 * thud,
      y + 4 * Math.sin(17 * t) - 23 * recoil + 36 * escape,
    );
    this.world.scale.set(
      (0.63 + 0.37 * arrive) * (1 - 0.136 * thud) * scale,
      (0.68 + 0.32 * arrive + 0.13 * thud) * scale,
    );
    this.world.rotation =
      0.09 * bob + 0.33 * thud - 0.27 * recoil + 0.43 * (1 - arrive);
    this.world.alpha = ease.outQuad(t / 0.09) * (1 - escape);
    this.west.visible = this.east.visible = age >= 0;
    this.full.visible = age < 0;
    this.laser.view.position.copyFrom(source.position);
    const burn = ease.inQuad((t - 0.433) / 0.097);
    this.laser.aim(
      t,
      this.world.x,
      this.world.y,
      1.19 * burn * (1 - ease.outQuad(age / 0.082)),
      burn,
    );
    this.split(t, age, tap);
    this.scatter(age, span);
  }
}

/** An unauthorised peck. One weather satellite, two live strike lanes and an egg-sized planet. */
export class WeatherReport extends Encore<ScorchedEarth> {
  private readonly satellite: Satellite;
  private readonly earth: BadEgg;
  private readonly desk: WeatherDesk;
  private readonly chicken: ButtonPecker;

  constructor(decor: Container, art: FuryArt) {
    super(decor, art, 'orbital', ScorchedEarth);
    this.desk = new WeatherDesk(art, this.view);
    this.earth = new BadEgg(art, this.view);
    this.chicken = new ButtonPecker(art, this.view);
    this.satellite = new Satellite(art, this.view);
  }

  /** Fork once per lane. A second high catch in the same squeeze takes over the arc. @hot */
  intercept(caught: readonly number[], blows: Blows) {
    for (const uid of caught) {
      if (!blows.held(uid)) continue;
      const point = blows.point(uid);
      if (!point) continue;
      const lane = point.x < 0 ? this.left : this.right;
      lane.ray.fork(Math.abs(point.x), point.y);
    }
  }

  /** The stage ceiling is the lower of the scoreboard and the headline. @hot */
  override pose(
    t: number,
    reach: number,
    span: number,
    leftTap: number,
    rightTap: number,
    ceiling = 252,
    leftHit = leftTap,
    rightHit = rightTap,
    bout = false,
  ) {
    const above = Math.min(354, ceiling - 7);
    // In a low ring the two bosses take both wings. On phones they step back.
    const shift = bout ? ease.smoothstep((354 - above) / 74) : 0;
    const wide = shift * ease.smoothstep((span - 290) / 90);
    const cast = 1 - 0.22 * shift - 0.12 * wide;
    const scale = Math.min(1 - 0.29 * shift - 0.14 * wide, (span - 146) / 155);
    const wing = Math.min(212 - 96 * shift - 50 * wide, span - 122 * scale);
    this.satellite.pose(t, above, leftTap, rightTap, wide);
    const lens = this.satellite.lens;
    this.left.ray.view.position.set(-lens.x, lens.y);
    this.right.ray.view.position.copyFrom(lens.position);
    // The cast answers every kick, but only a real catch fires the sight early.
    if (t < FORECAST.fire) super.pose(t, reach, span, leftHit, rightHit);
    else super.pose(t, reach, span, leftTap, rightTap);
    this.earth.pose(
      t,
      -wing - 4 - 26 * wide,
      -above + 68 - 14 * shift,
      span,
      leftTap,
      lens,
      cast,
    );
    this.desk.pose(t, wing, -above + 104 * scale - 8 * wide, scale, rightTap);
    this.chicken.pose(
      t,
      this.desk,
      this.earth.world,
      leftTap,
      this.satellite.port,
      cast,
    );
  }
}
