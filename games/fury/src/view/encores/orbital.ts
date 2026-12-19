import { Container, Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Blows } from '../players/impact';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';
import { Encore } from './duet';
import { FORECAST } from '../../sim/types/special';
import { ScorchedEarth, WeatherBeam } from './transmission';
import { Hatchling, WeatherDesk } from './weather-desk';
import { SkyCannon } from './sky-cannon';
import type { Layout } from '../stage';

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
    this.full = stuntProp(art, 'orbital', this.world, 12, 116, 'angry planet');
    this.west = stuntProp(art, 'orbital', this.world, 13, 116, 'west');
    this.east = stuntProp(art, 'orbital', this.world, 14, 116, 'east');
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

function tracer(label: string) {
  return new Graphics({ label })
    .poly([0, -3, 60, -6, 100, -9, 100, 9, 60, 6, 0, 3])
    .fill({ color: 0x287fff, alpha: 0.3 })
    .poly([0, -2, 74, -3, 100, -5, 100, 5, 74, 3, 0, 2])
    .fill({ color: 0x6afaff, alpha: 0.89 })
    .poly([0, -1, 53, -1.7, 100, -3.2, 100, 3.2, 53, 1.7, 0, 1])
    .fill(0xffffea);
}

/** A weather satellite, two live strike lanes and an egg-sized planet. */
export class WeatherReport extends Encore<ScorchedEarth> {
  readonly sky = new Container({ label: 'flight crew', visible: false });
  private readonly west = this.sky.addChild(tracer('left light'));
  private readonly east = this.sky.addChild(tracer('right light'));
  private readonly satellite: SkyCannon;
  private readonly earth: BadEgg;
  private readonly desk: WeatherDesk;
  private readonly chicken: Hatchling;
  private roof = 0;
  private sides = 0;

  constructor(decor: Container, art: FuryArt, overhead?: Container) {
    super(decor, art, 'orbital', ScorchedEarth);
    (overhead ?? this.view).addChild(this.sky);
    this.earth = new BadEgg(art, this.sky);
    this.satellite = new SkyCannon(art, this.sky);
    this.desk = new WeatherDesk(art, this.sky);
    this.chicken = new Hatchling(art, this.sky);
  }

  /** The lens fits in the high gap between the gauges. Its two wings have less headroom. @hot */
  frame(layout: Layout, bout: boolean) {
    const { board, sky, zoom, ground } = layout;
    const strip = bout ? sky.orbitBout : sky.orbit;
    this.roof = Math.min(445, (ground - strip.bottom) / zoom - 7);
    this.sides = Math.min(
      435,
      (ground - Math.max(board.bottom, strip.bottom)) / zoom - 7,
    );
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

  /** The sweep passes behind the actors while the crew stays clear of the flying bodies. @hot */
  override pose(
    t: number,
    reach: number,
    span: number,
    leftTap: number,
    rightTap: number,
    _ceiling = 252,
    leftHit = leftTap,
    rightHit = rightTap,
    bout = false,
  ) {
    this.sky.visible = true;
    const scale = Math.max(0.6, Math.min(1.15, (this.roof - 207) / 110));
    const crew = Math.min(
      1.08,
      (span - 117) / 178,
      Math.max(0.68, (this.sides - 112) / 160),
    );
    // Keep both boss silhouettes recognisable, especially on a short phone held sideways.
    const pinch = bout ? ease.smoothstep((327 - this.sides) / 80) : 0;
    const wing = Math.min(span - 150 * crew - 19, 194 - 81 * pinch);
    this.satellite.pose(t, -this.roof, scale, leftTap, rightTap);
    const lens = this.satellite.lens;
    this.left.ray.view.position.set(-lens.x, lens.y);
    this.right.ray.view.position.copyFrom(lens.position);
    // The cast answers every kick, but only a real catch fires the sight early.
    if (t < FORECAST.fire) super.pose(t, reach, span, leftHit, rightHit);
    else super.pose(t, reach, span, leftTap, rightTap);
    this.left.ray.transmit(this.west, -1);
    this.right.ray.transmit(this.east, 1);
    this.earth.pose(
      t,
      -Math.min(219 - 103 * pinch, span - 100),
      -this.sides + 62 * crew,
      span,
      leftTap,
      lens,
      crew,
    );
    this.desk.pose(t, wing, -this.sides + 115 * crew, crew, rightTap);
    this.chicken.pose(t, this.earth.world, leftTap, this.satellite.port, crew);
  }
}
