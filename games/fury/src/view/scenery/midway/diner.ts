import { Container, type Sprite } from 'pixi.js';
import { ease, type Tier } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { RunningLeg } from '../dinner/leg';
import { midwayArc, midwayJoint, midwayMount } from './mechanism';
import type { MidwaySheet } from './pages';
import type { MidwayWreck } from './wreck';

class Condiment {
  private readonly bottle = new Container({ label: 'pallbearer' });
  private readonly arm: Sprite;
  private readonly face: Sprite;
  private readonly spray: Sprite;
  private readonly foot: Sprite;
  private readonly leg: Sprite;
  private readonly side: number;
  private readonly x: number;

  constructor(
    booths: Container,
    sauce: Container,
    art: MidwaySheet,
    x: number,
    ketchup: boolean,
  ) {
    booths.addChild(this.bottle);
    this.x = x;
    this.leg = midwayJoint(sauce, art, 'limb', x, 523, 34, 19);
    this.foot = midwayJoint(sauce, art, 'roller', x, 524, 16, 8);
    this.foot.label = 'runaway skate';
    this.side = ketchup ? 1 : -1;
    this.arm = midwayJoint(this.bottle, art, 'limb', -8, -22, 34, 19);
    midwayJoint(
      this.bottle,
      art,
      ketchup ? 'ketchup' : 'mustard',
      0,
      0,
      25,
      50,
    ).scale.set(1.19, 1.32);
    this.face = midwayJoint(
      this.bottle,
      art,
      ketchup ? 'grin' : 'cry',
      3,
      -27,
      21,
      21,
    );
    this.face.scale.set(0.82);
    this.spray = midwayJoint(
      sauce,
      art,
      ketchup ? 'spritz' : 'gold',
      0,
      0,
      7,
      47,
    );
  }

  squash(w: MidwayWreck | null, i: number) {
    this.leg.visible = this.foot.visible = w !== null;
    if (!w) return;
    const beat = this.side === 1 ? w.left : w.right;
    const stride = Math.sin(w.elapsed * 11 + 2.4 * beat.travel + i * Math.PI);
    const pitch = Math.PI * 0.5 + 0.69 * stride;
    const leg = (1.34 + 0.55 * beat.pulse) * w.entered;
    this.leg.rotation = pitch;
    this.leg.scale.set(leg);
    this.foot.x = this.x - 24 * leg * Math.cos(pitch);
    this.foot.y = 523 - 24 * leg * Math.sin(pitch);
    this.foot.rotation = 1.15 * stride + 0.63 * beat.pulse;
    this.foot.scale.set(1.44 * w.entered);
    this.bottle.y = w.mix(this.bottle.y, 543);
    this.bottle.scale.y *= 1 - w.entered;
    if (w.entered === 1) this.bottle.visible = false;
    const u = w.elapsed < 0.57 ? w.elapsed / 0.57 : beat.flight;
    const arc = midwayArc(u, 1);
    const splat = arc * (1 + 0.29 * w.power);
    this.spray.visible = splat > 0;
    this.spray.position.set(this.x + 125 * u * this.side, 499 - 122 * arc);
    this.spray.scale.set(1.94 * this.side * splat, 1.28 * splat);
    this.spray.rotation = this.side * (2.2 * u - 0.64);
  }

  frame(t: number, i: number, press: number) {
    const panic = midwayArc(t - 2.18, 0.85);
    const bounce =
      midwayArc(t - 0.27 * i, 1.12) + midwayArc(t - 1.12 - 0.13 * i, 0.98);
    const sit = ease.outBack((t - 0.2 * i) / 0.49);
    const stand = sit - ease.inOutQuad((t - 2.52 - 0.04 * i) / 0.48);
    const fling = ease.linear((t - 2.88 - 0.047 * i) / 0.98);
    const splat = midwayArc(fling, 1);
    this.bottle.visible = stand > 0;
    this.bottle.position.set(
      this.x,
      549 - 9 * stand - 22 * bounce - 17 * panic,
    );
    this.bottle.scale.set(this.side, stand * (1 - 0.6 * press));
    this.bottle.rotation = 0.23 * this.side * Math.sin(5.3 * t) - 0.34 * panic;
    this.arm.rotation = (0.82 + 0.41 * panic) * Math.sin(12.1 * t);
    this.face.rotation = 0.25 * Math.sin(9.7 * t);
    this.spray.visible = splat > 0;
    this.spray.position.set(
      this.x + this.side * 158 * fling,
      523 - 116 * splat,
    );
    this.spray.scale.set(this.side * 1.42 * splat, 0.92 * splat);
    this.spray.rotation = this.side * (2.6 * fling - 0.78);
  }
}

/** The lid pins the waiter under the tray until the spring releases. */
class PickleWaiter {
  private readonly cart = new Container({ label: 'waiter' });
  private readonly waiter: Sprite;
  private readonly roller: Sprite;
  private readonly tray: Sprite;
  private readonly guest: RunningLeg;

  constructor(booths: Container, art: MidwaySheet, cast: FuryArt) {
    booths.addChild(this.cart);
    this.roller = midwayJoint(this.cart, art, 'roller', 0, 0, 16, 21);
    this.tray = midwayJoint(this.cart, art, 'tray', 0, -11, 34, 22);
    this.guest = new RunningLeg(this.cart, cast);
    this.waiter = midwayJoint(this.cart, art, 'pickle', 0, -23, 34, 62);
  }

  pin(w: MidwayWreck, room: number) {
    const push = 1 - ease.smoothstep(w.releaseAge / 0.12);
    this.cart.x = w.mix(this.cart.x, 880 + 11 * w.swing * push);
    this.cart.y = w.mix(this.cart.y, 533 - 5 * w.lift * push);
    this.waiter.y = w.mix(this.waiter.y, -11);
    this.waiter.rotation = w.mix(this.waiter.rotation, 0.31 * w.swing * push);
    this.cart.scale.y = w.mix(this.cart.scale.y, 1);
    this.tray.rotation = w.mix(this.tray.rotation, -0.11);
    this.cart.visible = true;
    if (w.releaseAge >= 0) this.escape(w, room);
  }

  /** The trolley skids to a stop under its own waiter. Later kicks bounce the whole stack. @hot */
  private escape(w: MidwayWreck, room: number) {
    const age = w.releaseAge;
    const flight = ease.linear((age - 0.2) / 0.98);
    const leap = midwayArc(flight, 1);
    const rebound = midwayArc(age - 1.18, 0.31);
    const skid = ease.outQuad((age - 1.18) / 0.31);
    // Roll away from the safety sign. It covers the left-hand booths on a phone.
    const travel = 72 * flight + 18 * skid;
    const hop = skid * w.lift;
    const rise = room * room;
    this.cart.x += travel + 11 * skid * w.swing;
    // The middle of the counter has a raised hub at y=519. Land the wheel on its crest.
    const hub = 25 * ease.inQuad((flight - 0.3) / 0.7);
    const bounce = Math.min(1, 3 * room) * (14 * rebound + 17 * hop);
    this.cart.y -= hub + (5 + 60 * rise) * leap + bounce;
    this.cart.rotation += -0.21 * leap + 0.14 * rebound + 0.17 * skid * w.swing;
    this.roller.rotation += travel / 11;
    this.tray.rotation += 0.12 * leap;

    // Keep the spin about his belly in the air and return both shoes to the plate.
    const turn = 2 * Math.PI * ease.smoothstep(flight);
    const size = Math.min(0.63, 0.3 + 1.8 * room) + room * (1.53 + 0.71 * leap);
    const stretch = ease.smoothstep((age - 0.14) / 0.21);
    this.tray.scale.set(1 + 1.36 * room * stretch, 1 + 0.6 * room * stretch);
    const body = this.waiter.scale;
    body.set(
      body.x + (size - body.x) * stretch,
      body.y + (size - body.y) * stretch,
    );
    this.waiter.x = -28 * size * Math.sin(turn);
    this.waiter.y -=
      (2 + 41 * rise * room) * leap + 28 * size * (1 - Math.cos(turn));
    this.waiter.rotation += turn;
    this.hitchhiker(age, room);
  }

  /** The runaway hops out from under the waiter and keeps pace on the right rim. */
  private hitchhiker(age: number, room: number) {
    const leg = this.guest.view;
    const up = ease.smoothstep((age - 0.3) / 0.27);
    leg.visible = up > 0;
    if (!leg.visible) return;
    const scale = (0.18 + 0.55 * room) * up;
    const rim = this.tray.scale.x * 30 * up;
    leg.scale.set(scale);
    leg.x = rim * Math.cos(this.tray.rotation);
    leg.y = this.tray.y + rim * Math.sin(this.tray.rotation) - 76 * scale;
    this.guest.pedal(age);
  }

  frame(t: number, press: number, age: number) {
    if (age < 0 && this.guest.view.visible) this.guest.view.visible = false;
    const start = ease.outCubic((t - 0.36) / 1.68);
    const escape = ease.inQuad((t - 4.4) / 2.19);
    const flight = midwayArc(t - 4.28, 1.28) + 0.27 * midwayArc(t - 5.56, 0.52);
    const off = ease.inQuad((t - 6.11) / 0.45);
    const wheel = Math.sin(t * 16.2);
    this.cart.visible = start > 0 && off < 1;
    this.cart.position.set(
      661 + 218 * start + 307 * escape,
      562 - 29 * start + 28 * off + 1.7 * wheel,
    );
    this.cart.rotation = 0.04 * wheel;
    this.cart.scale.y = (1 - off) * ease.outQuad(start * 2);
    this.roller.rotation = 0.47 * Math.sin(t * 9.4);
    this.tray.rotation = -0.11 + 0.22 * flight;
    this.tray.scale.set(1);
    this.waiter.position.set(0, -13 - 87 * flight);
    this.waiter.rotation =
      0.24 * Math.sin(t * 6.3) +
      2 * Math.PI * ease.smoothstep((t - 4.34) / 1.14);
    this.waiter.scale.set(1 + 0.27 * press, 1 - 0.83 * press);
  }
}

/** Four pallbearers squirt their final condiments. The pickle lives to serve another wake. */
export class LastRitesDiner {
  readonly view = new Container({ label: 'Last Rites Diner' });
  private readonly lid = this.view.addChild(
    new Container({ label: 'cloche hinge' }),
  );
  private readonly fabric: Container;
  private readonly fringe: Sprite;
  private readonly waiter: PickleWaiter;
  private readonly bottles: Condiment[];
  private room = 1;

  constructor(art: MidwaySheet, cast: FuryArt) {
    const booths = this.view.addChild(new Container());
    const sauce = new Container();
    this.bottles = [
      new Condiment(booths, sauce, art, 687, true),
      new Condiment(booths, sauce, art, 785, false),
      new Condiment(booths, sauce, art, 1020, true),
      new Condiment(booths, sauce, art, 1148, false),
    ];
    this.waiter = new PickleWaiter(booths, art, cast);
    this.view.addChild(this.lid);
    this.lid.position.set(1411, 420);
    this.lid.pivot.copyFrom(this.lid.position);
    midwayJoint(this.lid, art, 'strut', 1408, 414, 60, 16).scale.x = 1.49;
    midwayJoint(this.lid, art, 'cloche', 545, 200);
    this.fabric = midwayMount(this.lid, art, 'check', 1320, 356, 4, 9);
    this.fringe = midwayJoint(this.fabric, art, 'fold', 38, 66, 23, 2);
    this.view.addChild(sauce);
    midwayJoint(this.view, art, 'counter', 607, 506);
  }

  /** The tray starts at 522 in the 1024-high painting. Reserve headroom above the spinning hat. */
  fitSky(top: number) {
    this.room = ease.linear((522 + 1024 * top - 80) / 326);
  }

  /** The napkin swings on two seams. The second follows only after the first has taken the hit. @hot */
  frame(time: number, tier: Tier, wreck: MidwayWreck | null) {
    const t = time % 7.18;
    const close =
      ease.inCubic((t - 2.31) / 0.68) -
      0.09 * midwayArc(t - 2.99, 0.18) -
      ease.outQuad((t - 4.04) / 0.98);
    const age = wreck?.releaseAge ?? -1;
    const opening = ease.outCubic((age - 0.12) / 0.22);
    const squeeze = 1 - ease.smoothstep(age / 0.12);
    const pump = wreck
      ? Math.min(0.84, (0.13 + 0.75 * wreck.power) * wreck.lift)
      : 0;
    const clamp = 1 - squeeze * (0.07 + pump);
    const press = wreck ? wreck.mix(close, clamp * (1 - opening)) : close;
    const nudge = wreck ? 0 : midwayArc(t - 2.07, 0.43);
    const flap = midwayArc(t - 2.88, 0.64) + 0.51 * midwayArc(t - 3.52, 0.46);
    const settle = ease.inOutQuad((age - 0.81) / 0.37);
    const kickback =
      0.055 * (midwayArc(age - 1.18, 0.31) + settle * (wreck?.lift ?? 0));
    this.lid.rotation =
      0.036 * nudge -
      0.198 * press +
      this.room * (0.6 * opening - 0.37 * settle + kickback);
    this.fabric.rotation =
      0.051 * Math.sin(time * 4.1) -
      0.15 * press +
      0.42 * flap -
      0.65 * midwayArc(age - 0.18, 0.57);
    this.fringe.rotation =
      0.074 * Math.sin(time * 4.3 - 0.8) + 0.78 * flap * Math.sin(t * 8.6);
    this.waiter.frame(t, press, age);
    if (wreck) this.waiter.pin(wreck, this.room);
    for (let i = 0; i < this.bottles.length; i++) {
      const bottle = this.bottles[i];
      if (!bottle) continue;
      bottle.frame(t, i, press);
      bottle.squash(wreck, i);
    }
    this.fringe.skew.x = tier > 1 ? 0 : 0.084 * Math.sin(time * 3.8);
  }
}
