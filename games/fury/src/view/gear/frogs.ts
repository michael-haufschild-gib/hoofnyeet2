import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { DROP_TIME, frogFlight } from '../../sim/gear/gadgets';
import { beforeDeadline } from '../../sim/tuning';
import type { FuryState, Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { laneDepth, laneRise } from '../players/runway';
import type { Theatre } from '../supers/weapon';
import type { Discharge } from './sight';

const WEATHER = '/arcade/weather.webp';
const SCALE = 78 / 144;

/** Cold edges separate the brown wool and maroon silk from a busy crowd. */
function frost(points: number[], x: number, y: number) {
  const ice = new Graphics()
    .poly(points)
    .fill(0xc5ffff)
    .stroke({ color: 0x29103a, width: 5, join: 'round' });
  ice.position.set(x, y);
  return ice;
}

/** An umbrella unfurls above the fist. Both cuts meet on the eight-pixel shaft at row 89. */
class AirFrog {
  readonly view = new Container({ label: 'umbrella frog' });
  private readonly canopy = new Container({ label: 'parasol' });
  private readonly pancake: Texture;

  constructor(art: FuryArt) {
    this.pancake = art.frame(WEATHER, 516, 242, 238, 236);
    const trim = frost(
      [
        94, 94, 110, 84, 145, 88, 166, 81, 185, 93, 200, 117, 162, 148, 154,
        189, 112, 217, 60, 218, 48, 241, 24, 242, 32, 215, -5, 228, -6, 196, 38,
        156, 1, 160, 13, 132, 67, 110,
      ],
      -119,
      -118,
    );
    const edge = frost(
      [
        37, 81, 62, 39, 104, 10, 144, -6, 183, 3, 219, 20, 245, 62, 227, 61,
        210, 82, 192, 80, 173, 88, 153, 85, 115, 90, 72, 94,
      ],
      -166,
      -90,
    );
    const body = new Sprite(art.frame(WEATHER, 516, 331, 238, 147));
    body.anchor.set(0.5, 29 / 147);
    const silk = new Sprite(art.frame(WEATHER, 516, 242, 238, 90));
    silk.anchor.set(166 / 238, 1);
    this.canopy.addChild(edge, silk);
    this.canopy.position.set(47, -28);
    this.view.addChild(trim, body, this.canopy);
  }

  /** The canopy lags the body, then shoves its passenger belly-first into the track. @hot */
  pose(k: number, size: number, bank: number) {
    const open = ease.outBack((k - 0.15) / 0.4);
    const slam = ease.inQuad((k - 0.86) / 0.14);
    const gust = Math.sin(14 * k) * (1 - k);
    this.canopy.scale.set(0.14 + 0.86 * open, 1 + 0.18 * gust - 0.85 * slam);
    this.canopy.rotation = -0.36 * bank + 0.26 * gust;
    const scale = size / 236;
    this.view.rotation = bank + 0.11 * gust;
    this.view.scale.set(scale * (1 + 0.36 * slam), scale * (1 - 0.46 * slam));
  }

  /** The frog and its folded umbrella land at the same bend as the actual blast. */
  land(on: Theatre, side: Side, d: number) {
    const { arena, gore, cues, roll, stage } = on;
    const back = laneDepth(stage.layout.span, d);
    const x = side * (d - back);
    const floor = laneRise(back);
    const squashed = arena.leave(this.pancake, x, 44, 22);
    squashed.y -= floor;
    squashed.scale.x *= side;
    gore.spray(x, -20 - floor, 0x7ed321, 12, 0);
    cues.play('frog', roll());
  }
}

/** Ordinary rain takes the direct route without borrowing the fridge's trip across the sky. */
export class RainFrog extends AirFrog {
  private mark = 0;
  private spin = 0;
  private start = 0;
  private span = 0;
  private side: Side = 1;

  drop(on: Theatre, ev: Discharge, time: number) {
    this.mark = Math.abs(ev.x);
    this.side = ev.side;
    this.start = time;
    this.span = ev.delay;
    this.spin = (on.roll() - 0.5) * 7;
    this.view.visible = true;
    this.place(on, 0);
  }

  private place(on: Theatre, k: number) {
    const back = laneDepth(on.stage.layout.span, this.mark);
    this.pose(k, 64, this.spin * (1 - k));
    const feet = 118 * this.view.scale.y;
    this.view.position.set(
      this.side * (this.mark - back),
      -760 + k * k * (760 - feet - laneRise(back)),
    );
    this.view.scale.x *= this.side;
  }

  /** The view's dt can stop short of the simulation's strike time on a busy frame. */
  update(on: Theatre, s: FuryState) {
    if (!this.view.visible) return;
    const due = this.start + this.span;
    if (
      s.phase === 'dead' ||
      (s.phase === 'clear' && beforeDeadline(s.since, due))
    ) {
      this.view.visible = false;
      return;
    }
    if (beforeDeadline(s.time, due)) {
      this.place(on, (s.time - this.start) / this.span);
      return;
    }
    this.view.visible = false;
    this.land(on, this.side, this.mark);
  }
}

function bolt() {
  return new Graphics()
    .poly([-4, 0, -11, -18, 1, -8, 4, -14, 7, -2])
    .fill(0xefffff)
    .stroke({ color: 0x104183, width: 2, join: 'round' })
    .poly([-6, -3, 0, -7, 6, -3, 6, 3, 0, 7, -6, 3])
    .fill(0xffcc32)
    .stroke({ color: 0x361323, width: 2 })
    .circle(0, 0, 2.3)
    .fill(0x361323);
}

/** The old hinge leaves with the first blow. A later fish shot can turn the box but cannot turn the cargo. */
export class FrogVolley {
  private readonly hatch = new Container({
    label: 'blown hatch',
    visible: false,
  });
  private readonly flight = new Container({ visible: false });
  private readonly loose = [bolt(), bolt()];
  private readonly riders: AirFrog[] = [];
  private readonly on: Theatre;
  private readonly door: Sprite;
  private targets?: readonly number[];
  private landed = 0;
  private launch = 0;

  constructor(on: Theatre, door: Sprite) {
    this.on = on;
    this.door = door;
    // The door breaks through the spray. Keep the riders behind jugglable prizes.
    this.flight.zIndex = -0.5;
    on.stage.actors.addChild(this.flight);
    on.stage.fx.addChild(this.hatch);
    for (const pin of this.loose) this.hatch.addChild(pin);
  }

  /** The party size matches the number of paid frog strikes. */
  load(targets: readonly number[], facing: Side, time: number) {
    this.targets = targets;
    this.launch = time;
    this.hatch.scale.x = facing;
    this.flight.scale.x = facing;
    this.landed = 0;
    while (this.riders.length < targets.length) {
      const rider = new AirFrog(this.on.art);
      this.riders.push(rider);
      this.flight.addChild(rider.view);
    }
    for (const rider of this.riders) rider.view.visible = false;
  }

  private burst() {
    // Landing droplets have just joined the layer. Bring the hinge through them once.
    const { fx } = this.on.stage;
    const last = fx.children.length - 1;
    if (fx.children[last] !== this.hatch) fx.setChildIndex(this.hatch, last);
    this.hatch.visible = true;
    this.flight.visible = true;
    this.door.anchor.set(0.5);
    this.door.skew.y = 0;
    this.on.cues.play('spring-croak');
  }

  /** Two bolts shear off. The freed panel cartwheels over the box and skids out along its own lane. @hot */
  private spin(age: number, distance: number) {
    const t = ease.linear(age / 0.39);
    const skid = ease.linear((age - 0.39) / 0.18);
    const leap = 4 * t * (1 - t);
    const panel = this.door;
    panel.visible = skid < 1;
    if (panel.visible) {
      // Swing through the spray only above head height, keeping approaching threats in front.
      const layer = t > 0.16 && t < 0.78 ? this.hatch : this.flight;
      if (panel.parent !== layer) layer.addChildAt(panel, 0);
      const edge = this.on.stage.layout.span + 72 - distance;
      // Re-centre the 77-unit panel from its .92 hinge at x=39 before adding spin.
      const x = 39 - (0.92 - 0.5) * 77 - leap * 18 - 24 * t;
      const floor = -10 - this.hatch.y;
      panel.position.set(
        x - (edge + x) * skid,
        -51 + (floor + 51) * t - 123 * leap - 65 * skid * (1 - skid),
      );
      panel.rotation = -7.85 * t - 0.18 * skid;
      panel.scale.set(
        SCALE * (1 - 0.77 * ease.smoothstep((t - 0.75) * 4)),
        SCALE * Math.cos(6.28 * t),
      );
    }
  }

  /** One torn bolt shoots into the lane while its twin spins off behind the fridge. @hot */
  private shear(age: number) {
    const kick = ease.linear(age / 0.31);
    for (let i = 0; i < this.loose.length; i++) {
      const pin = this.loose[i];
      if (!pin) continue;
      pin.visible = kick < 1;
      pin.rotation = (i ? 16 : -17) * kick;
      pin.position.set(
        35 + (i ? 44 : -104) * kick,
        -83 + i * 60 - 334 * kick * (1 - kick) + 22 * kick,
      );
      pin.scale.set(1 - ease.inQuad(kick));
    }
  }

  /** Spacing the exits at the same interval as the impacts keeps every umbrella readable. @hot */
  private spring(rider: AirFrog, d: number, index: number, age: number) {
    const k = ease.linear(
      (age - frogFlight(index) + frogFlight(0)) / frogFlight(0),
    );
    const node = rider.view;
    node.visible = k > 0;
    if (!node.visible) return;
    const back = laneDepth(this.on.stage.layout.span, d);
    const x = d - back + Math.abs(this.hatch.x);
    const arc = 4 * k * (1 - k);
    const rise = 164 + index * 16;
    const y = -20 - laneRise(back) - this.hatch.y;
    node.position.set(16 + (x - 16) * k, -52 + (52 + y) * k - rise * arc);
    rider.pose(
      k,
      33 + 50 * ease.outQuad(4 * k),
      0.96 * (k - 0.52) - 0.18 * arc,
    );
  }

  private arrive(time: number, age: number, targets: readonly number[]) {
    const side = this.hatch.scale.x < 0 ? -1 : 1;
    for (let i = this.landed; i < targets.length; i++) {
      const rider = this.riders[i],
        d = targets[i];
      if (!rider || d === undefined) continue;
      // Match packFrogs' order of addition even on a strike between two ticks.
      const due = this.launch + (DROP_TIME + frogFlight(i));
      if (beforeDeadline(time, due)) this.spring(rider, d, i, age);
      else {
        rider.view.visible = false;
        rider.land(this.on, side, d);
        this.landed++;
      }
    }
  }

  /** The simulation clock, including a jump over several landings, is authoritative. */
  update(time: number, origin: Container) {
    const age = time - (this.launch + DROP_TIME);
    if (!this.targets || beforeDeadline(time, this.launch + DROP_TIME)) return;
    if (!this.hatch.visible) this.burst();
    this.hatch.position.copyFrom(origin.position);
    this.flight.position.copyFrom(origin.position);
    this.spin(age, Math.abs(origin.x));
    this.shear(age);
    this.arrive(time, age, this.targets);
    if (age >= 0.57) this.clear();
  }

  clear() {
    this.hatch.visible = false;
    this.flight.visible = false;
    this.targets = undefined;
    for (const rider of this.riders) rider.view.visible = false;
    if (this.door.parent === this.hatch || this.door.parent === this.flight)
      this.door.visible = false;
  }
}
