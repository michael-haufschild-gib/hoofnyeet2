import {
  Container,
  Graphics,
  Point,
  type PointData,
  type Texture,
} from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { RAMPART, wallStrength } from '../../sim/chart/rampart';
import { STEP } from '../../sim/tuning';
import type { Rampart } from '../../sim/types/rampart';
import type { Enemy, FuryState, Side } from '../../sim/types/types';
import {
  blowOff,
  boiler,
  jawPlate,
  ploughBed,
  rivetHead,
  splitIron,
  swarf,
} from './iron';

class Rivet {
  private readonly head = rivetHead();
  private readonly y: number;
  private off = -1;
  constructor(plate: Container, i: number, h: number) {
    this.y = -7 - (i * (h - 16)) / 3;
    plate.addChild(this.head);
  }

  pop(i: number, clock: number, seated: boolean, loaded: boolean) {
    if (seated) this.off = -1;
    else if (this.off < 0) this.off = clock;
    const age = this.off < 0 ? 0 : clock - this.off;
    const head = this.head;
    head.visible = !loaded && age < 0.27;
    if (!head.visible) return;
    head.position.set(
      -1 + (85 + i * 38) * age,
      this.y + age * (810 * age - 195 - i * 42),
    );
    head.rotation = age * (20 - i * 10);
    head.alpha = 1 - ease.smoothstep((age - 0.14) / 0.13);
  }
}

class Plate {
  readonly plate = new Container({ label: 'armour plate' });
  private readonly bolts: Rivet[] = [];
  private readonly crack;
  private readonly x: number;
  private freed = -1;
  private pins = -1;
  private hit = -1;
  private readonly chips = swarf();

  constructor(group: Container, index: number, size: number) {
    const rise = 56 - index * 5;
    const width = 103 / size;
    this.x = 110 - (index + 0.5) * width;
    this.plate.addChild(jawPlate(rise));
    this.crack = this.plate.addChild(splitIron(rise));
    for (let i = 0; i < RAMPART.panel; i++)
      this.bolts.push(new Rivet(this.plate, i, rise));
    this.plate.scale.x = width / 26;
    this.chips.position.set(this.x, -rise * 0.65);
    group.addChild(this.plate, this.chips);
  }

  private shear(age: number, i: number) {
    const body = this.plate;
    const kick = Math.max(0, 1 - age / 0.42);
    body.visible = kick > 0;
    body.alpha = Math.min(1, kick * 3);
    body.rotation = age * (9 + i * 2);
    body.position.set(
      this.x + (130 + 41 * i) * age,
      -13 + age * (765 * age - 345 + 31 * i),
    );
  }

  private sparks(age: number) {
    const bits = this.chips;
    bits.visible = age >= 0 && age < 0.18;
    if (!bits.visible) return;
    bits.scale.set(0.25 + 0.52 * ease.outCubic(age / 0.15));
    bits.rotation = age * 0.58;
    bits.alpha = 1 - ease.smoothstep((age - 0.04) / 0.14);
  }

  private crackOpen(n: number, clock: number, spent: boolean) {
    if (n < this.pins && !spent) this.hit = clock;
    if (!n && this.freed < 0)
      this.freed = this.pins < 0 || spent ? clock - 1 : clock;
    this.pins = n;
    this.crack.visible = !spent && n < RAMPART.panel;
    this.sparks(clock - this.hit);
    let j = 0;
    for (const bolt of this.bolts) {
      bolt.pop(j, clock, j < n, spent);
      j++;
    }
  }

  strike(i: number, pins: number, clock: number, spent: boolean) {
    const n = Math.min(RAMPART.panel, Math.max(0, pins));
    const shell = this.plate;
    this.crackOpen(n, clock, spent);
    if (!n) return this.shear(clock - this.freed, i);
    this.freed = -1;
    shell.position.set(
      this.x,
      -13 - 9 * (1 - ease.outCubic((clock - this.hit) / 0.1)),
    );
    shell.rotation = 0;
    shell.alpha = 1;
    shell.visible = true;
    shell.tint = spent ? 0xff9f69 : 0xffffff;
    shell.scale.y = 1;
  }

  /** The last unbroken tooth folds into the round that will wear it. */
  feed(to: Point, load: number) {
    const p = ease.smoothstep(load);
    const body = this.plate;
    body.position.set(
      this.x + (to.x - this.x) * p,
      -13 + (to.y + 13) * p - 38 * p * (1 - p),
    );
    body.rotation = -1.3 * p;
    body.scale.y = 1 - 0.7 * p;
    body.alpha = 1 - ease.smoothstep((p - 0.35) / 0.6);
  }
}

/** Both flanks mirror the same broken teeth. Each headliner holds its charge above the steel. */
export class Cowcatcher {
  readonly view = new Container();
  private readonly crest;
  private readonly jaws: Plate[] = [];
  private readonly arrow = new Graphics({ label: 'fuse' })
    .roundRect(0, -3, 106, 5, 1)
    .fill(0xff481c)
    .rect(0, -3, 106, 2)
    .fill(0xfff66b);
  private readonly flame = new Graphics({ label: 'burning end' })
    .poly([-8, -2, 0, -6, 10, -11, 4, 0, 14, 5, 3, 4, 0, 9, -3, 3, -11, 4])
    .fill(0xff531d)
    .circle(0, 0, 4)
    .fill(0xfffe87);
  private readonly steam = blowOff();
  private readonly rack = new Container({ label: 'carriage' });
  private readonly target = new Point();
  private readonly body: Container;
  private readonly side: Side;
  private prior = -1;
  private recoil = -1;

  constructor(body: Container, side: Side, round: Texture, stop: number) {
    this.body = body;
    const size = Math.ceil(wallStrength(stop) / RAMPART.panel);
    this.side = side;
    this.view.label = side > 0 ? 'east wall' : 'west wall';
    this.view.addChild(this.steam, this.rack);
    this.rack.addChild(ploughBed());
    this.crest = this.rack.addChild(boiler(round));
    this.view.addChild(this.arrow, this.flame);
    for (let i = 0; i < size; i++)
      this.jaws.push(new Plate(this.view, i, size));
  }

  private burst(s: FuryState, time: number, tick: number) {
    const age = (s.step - tick) * STEP + time - s.time;
    const p = age / (RAMPART.restTicks * STEP);
    this.steam.visible = true;
    this.steam.scale.set(
      0.52 + 0.57 * ease.outCubic(p * 2),
      0.25 + 0.72 * ease.outCubic(p * 3),
    );
    this.steam.position.set(-17 + 86 * p, -1);
    this.steam.alpha = 1 - ease.smoothstep((p - 0.28) / 0.64);
    this.rack.x = 200 * p;
    this.rack.y = -395 * age + 900 * age * age;
    this.rack.rotation = p * 1.4;
    this.rack.alpha = 1 - ease.smoothstep((p - 0.25) / 0.6);
  }

  private shift(age: number, span: number, clock: number) {
    const armed = RAMPART.armTick * STEP;
    const pressure = ease.linear(
      (age - armed) / (RAMPART.fireTick * STEP - armed),
    );
    const spring = 1 - ease.outCubic((clock - this.recoil) / 0.14);
    const arrival = 1 - ease.outCubic((age - 0.18) / (armed - 0.18));
    const broad = Math.min(1, (span - 183) / 168);
    const travel = arrival * (span + 140) + 13 * spring;
    this.view.position.set(this.side * (145 + 20 * (1 - pressure) + travel), 5);
    this.view.scale.set(this.side * broad, 0.59 + 0.41 * broad);
    this.crest.rotation = -0.24 * arrival + 0.27 * spring;
    this.arrow.position.set(-2, -6);
    this.arrow.rotation = -0.03;
    this.arrow.scale.x = 1 - pressure;
    this.flame.position.set(104 - 106 * pressure, -9 + 3 * pressure);
  }

  /** The plough stands on the track, even as its owner lunges forward out of cover. */
  private anchor() {
    const body = this.body;
    body.updateLocalTransform();
    body.localTransform.applyInverse(this.view.position, this.view.position);
    this.view.rotation = -body.rotation;
    this.view.scale.x /= body.scale.x;
    this.view.scale.y /= body.scale.y;
  }

  /** Keep the line of fire clear until the new helmet leaves the barrel. */
  pose(
    s: FuryState,
    e: Enemy,
    wall: Rampart,
    time: number,
    span: number,
    muzzle: PointData,
  ) {
    const loading = wall.stage === 'load';
    const count = loading ? wall.shells : 0;
    const strength =
      wall.stage === 'push' ? wall.strength : count * RAMPART.panel;
    if (strength < this.prior) this.recoil = time;
    this.prior = strength;
    this.shift(time - s.since, span, time);
    this.anchor();
    this.flame.visible = this.arrow.visible = wall.stage === 'push';
    let i = 0;
    for (const jaw of this.jaws) {
      jaw.strike(i, strength - i * RAMPART.panel, time, loading);
      i++;
    }
    if (wall.stage === 'open') this.burst(s, time, wall.tick);
    else this.steam.visible = false;
    if (loading && wall.owner !== undefined)
      this.load(s, e, time, wall.owner, count, muzzle);
  }

  private load(
    s: FuryState,
    e: Enemy,
    time: number,
    owner: number,
    count: number,
    muzzle: PointData,
  ) {
    const jaw = this.jaws[count - 1];
    if (!jaw) return;
    for (const hand of s.enemies) {
      if (hand.uid !== owner) continue;
      const p = ease.linear(1 - (hand.next - time) / s.grid.beat);
      if (e === hand) {
        this.view.toLocal(muzzle, this.body, this.target);
        jaw.feed(this.target, p);
      } else jaw.plate.alpha = 1 - ease.smoothstep(p);
      if (count === 1) this.rack.x = 250 * ease.smoothstep(p);
      return;
    }
  }
}
