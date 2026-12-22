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

// The same sprung end stop takes a kick or rams a plate onto a loaded shot.
function striker() {
  const ink = 0x230f23;
  const steel = new Graphics({ label: 'spring ram' })
    .roundRect(-10, -80, 29, 84, 5)
    .fill(0xbe2226)
    .stroke({ color: ink, width: 5 })
    .rect(-9, -76, 4, 72)
    .fill(0xff642e)
    .rect(13, -77, 5, 72)
    .fill(0x731829);
  for (let y = -53; y <= -13; y += 20)
    steel.poly([-9, y, -9, y - 10, 13, y - 20, 13, y - 10]).fill(0xfff7cc);
  return steel
    .roundRect(-11, -84, 34, 11, 3)
    .fill(0xffaf22)
    .stroke({ color: ink, width: 4 })
    .rect(-7, -82, 23, 3)
    .fill(0xfffacc)
    .circle(3, -4, 12)
    .fill(0xffac26)
    .stroke({ color: ink, width: 4 })
    .circle(3, -4, 5)
    .fill(ink);
}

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
  private releaseAngle = 0;
  private pins = -1;
  private hit = -1;

  constructor(group: Container, index: number, size: number) {
    const rise = 56 - index * 5;
    const width = 88 / size;
    this.x = 110 - (index + 0.5) * width;
    this.plate.addChild(jawPlate(rise));
    this.crack = this.plate.addChild(splitIron(rise));
    for (let i = 0; i < RAMPART.panel; i++)
      this.bolts.push(new Rivet(this.plate, i, rise));
    this.plate.scale.x = width / 26;
    group.addChild(this.plate);
  }

  private shear(age: number, i: number) {
    const body = this.plate;
    const kick = Math.max(0, 1 - age / 0.42);
    body.visible = kick > 0;
    body.alpha = Math.min(1, kick * 3);
    body.rotation = this.releaseAngle + age * (9 + i * 2);
    body.position.set(
      this.x + (130 + 41 * i) * age,
      -13 + age * (765 * age - 345 + 31 * i),
    );
  }

  private crackOpen(n: number, clock: number, spent: boolean) {
    if (n < this.pins && !spent) this.hit = clock;
    if (!n && this.freed < 0) {
      this.releaseAngle = this.plate.rotation;
      this.freed = this.pins < 0 || spent ? clock - 1 : clock;
    }
    this.pins = n;
    this.crack.visible = !spent && n < RAMPART.panel;
    let j = 0;
    for (const bolt of this.bolts) {
      bolt.pop(j, clock, j < n, spent);
      j++;
    }
  }

  strike(i: number, pins: number, clock: number, spent: boolean, lean: number) {
    const n = Math.min(RAMPART.panel, Math.max(0, pins));
    const shell = this.plate;
    this.crackOpen(n, clock, spent);
    if (!n) return this.shear(clock - this.freed, i);
    this.freed = -1;
    shell.position.set(
      this.x,
      -13 - 9 * (1 - ease.outCubic((clock - this.hit) / 0.1)),
    );
    shell.rotation = lean;
    shell.alpha = 1;
    shell.visible = true;
    shell.scale.y = 1;
  }

  /** The last unbroken tooth folds into the round that will wear it. */
  feed(to: Point, load: number) {
    const p = ease.smoothstep(load / 0.42);
    const cap = ease.smoothstep((load - 0.38) / 0.38);
    const body = this.plate;
    body.position.set(
      this.x + (to.x - this.x) * p,
      -13 + (to.y + 29 - 33 * cap) * p,
    );
    body.rotation = body.rotation * (1 - p) + 1.42 * cap;
    body.scale.y = 1 - 0.6 * cap;
    body.alpha = 1 - ease.smoothstep((load - 0.79) / 0.16);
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
  private readonly ram = striker();
  private readonly chips = swarf();
  private readonly rack = new Container({ label: 'carriage' });
  private readonly target = new Point();
  private readonly body: Container;
  private readonly side: Side;
  private prior = -1;
  private recoil = -1;
  private folded = 0;
  private drawn = -1;
  private struckHere = false;
  private chambered = false;
  private fired = -1;
  private pitch = 0;
  private reach = 1;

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
    this.view.addChild(this.ram, this.chips);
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
    // A broken stop leaves with its hinge. A working one stays bolted down.
    this.ram.pivot.y = -41;
    this.ram.position.set(
      4 + 60 * ease.outQuad(p / 0.3) + 96 * p,
      -49 - 88 * p * (1 - p),
    );
    this.ram.rotation = 6.4 * p;
    this.ram.alpha = 1 - ease.smoothstep((p - 0.7) / 0.3);
  }

  // Both racks recoil, but a fresh connected hoof knocks shavings off its own end.
  private sparks(s: FuryState, struck: boolean, time: number) {
    const { lastKick, connectedTick } = s.pony;
    if (struck) {
      const kick =
        connectedTick !== undefined &&
        connectedTick > this.drawn &&
        lastKick.at === connectedTick * STEP &&
        lastKick.grade !== 'whiff';
      this.struckHere = !kick || lastKick.side === this.side;
    }
    this.drawn = s.step;
    const age = time - this.recoil;
    const bits = this.chips;
    bits.visible = this.struckHere && age < 0.2;
    if (!bits.visible) return;
    bits.position.set(4 + 15 * ease.outQuad(age / 0.12), -34);
    bits.scale.set(0.35 + 0.56 * ease.outQuad(age / 0.08));
    bits.rotation = 0.62 + age;
    bits.alpha = 1 - ease.smoothstep((age - 0.08) / 0.12);
  }

  private shift(age: number, span: number, clock: number, struck: boolean) {
    const armed = RAMPART.armTick * STEP;
    const pressure = ease.linear(
      (age - armed) / (RAMPART.fireTick * STEP - armed),
    );
    // The bed takes the hit first. A second blow catches the teeth mid-swing.
    const ticks = (clock - this.recoil) / STEP;
    const settle = 1 - ease.smoothstep((ticks - 5) / 22);
    const fold =
      settle * (this.folded + (1 - this.folded) * ease.outQuad(ticks / 5));
    if (struck) {
      this.recoil = clock;
      this.folded = fold;
    }
    const spring = struck ? 1 : settle;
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
    this.ram.position.set(4, -8);
    this.ram.rotation =
      1.45 * (1 - ease.inOutQuad((age - 0.55) / 0.4)) + 0.58 * fold;
    this.ram.scale.y = 1;
    const brace = -0.14 * (1 + pressure);
    return brace + (0.14 - brace) * fold;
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
    const lost = strength < this.prior;
    if (lost && this.chambered) {
      this.fired = time;
      this.pitch = this.ram.rotation;
      this.reach = this.ram.scale.y;
    }
    this.chambered = loading && wall.owner === e.uid;
    const struck = !loading && lost;
    this.prior = strength;
    const lean = this.shift(time - s.since, span, time, struck);
    this.sparks(s, struck, time);
    this.anchor();
    this.flame.visible = this.arrow.visible = wall.stage === 'push';
    let i = 0;
    for (const jaw of this.jaws) {
      jaw.strike(i, strength - i * RAMPART.panel, time, loading, lean);
      i++;
    }
    if (wall.stage === 'open') this.burst(s, time, wall.tick);
    else this.steam.visible = false;
    if (loading) this.load(s, e, time, wall.owner, count, muzzle);
  }

  private press(load: number) {
    const dx = Math.max(0, this.target.x - this.ram.x);
    const dy = Math.max(1, this.ram.y - this.target.y);
    const length = Math.min(136, Math.max(56, Math.hypot(dx, dy) - 16));
    const push = ease.smoothstep(load / 0.36);
    this.ram.rotation += (Math.atan2(dx, dy) - this.ram.rotation) * push;
    this.ram.scale.y += (length / 82 - 1) * push;
  }

  private withdraw(load: number) {
    this.rack.x = 250 * ease.smoothstep((load - 0.64) / 0.36);
    if (this.chambered)
      this.ram.alpha = 1 - ease.smoothstep((load - 0.86) / 0.14);
    else this.ram.x += this.rack.x;
  }

  private load(
    s: FuryState,
    e: Enemy,
    time: number,
    owner: number | undefined,
    count: number,
    muzzle: PointData,
  ) {
    this.ram.rotation =
      1.08 * ease.smoothstep((time - s.since - RAMPART.fireTick * STEP) / 0.24);
    // Keep supporting the round through the wrist snap. Only its magazine kicks back.
    const release = ease.linear((time - this.fired) / 0.27);
    const follow = 1 - ease.smoothstep(release);
    const hop = 4 * release * (1 - release);
    this.ram.rotation += (this.pitch - this.ram.rotation) * follow;
    this.ram.scale.y += (this.reach - 1) * follow;
    this.crest.position.set(131 + 31 * hop, -34 - 23 * hop);
    this.crest.rotation += 1.4 * hop;
    const jaw = this.jaws[count - 1];
    if (!jaw || owner === undefined) return;
    for (const hand of s.enemies) {
      if (hand.uid !== owner) continue;
      const p = ease.linear(1 - (hand.next - time) / s.grid.beat);
      if (e === hand) {
        this.view.toLocal(muzzle, this.body, this.target);
        this.press(p);
        jaw.feed(this.target, p);
      } else jaw.plate.alpha = 1 - ease.smoothstep(p);
      if (count === 1) this.withdraw(p);
      return;
    }
  }
}
