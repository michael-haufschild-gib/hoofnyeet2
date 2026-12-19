import { Container, type Sprite } from 'pixi.js';
import { ease, type Tier } from '../../../../../../packages/core/src/index';
import { midwayArc, midwayJoint, midwayMount } from './mechanism';
import type { MidwaySheet } from './pages';
import type { MidwayWreck } from './wreck';

class Pennant {
  private readonly throat: Container;
  private readonly fly: Sprite;

  constructor(
    ship: Container,
    art: MidwaySheet,
    x: number,
    y: number,
    k: number,
  ) {
    midwayJoint(ship, art, 'mast', x, y, 4, 4).scale.set(0.91, k);
    const post = ship.addChild(new Container());
    post.position.set(x, y + 15 * k);
    post.scale.set(k);
    this.throat = midwayMount(post, art, 'wind', 0, 0, 1, 3);
    this.fly = midwayJoint(this.throat, art, 'fly', 48, 18, 0, 18);
  }

  wave(t: number) {
    const fold = Math.sin(t);
    this.throat.skew.y = 0.13 * fold;
    this.fly.skew.y = -0.32 * Math.sin(t - 0.97);
    this.fly.scale.x = 0.93 + 0.08 * fold;
  }
}

/** The roll rides the chain until it trips the release. */
class Ballcock {
  private readonly roll: Sprite;
  private readonly top = new Container({ label: 'flush chain' });
  private readonly tail = new Container();
  private readonly weight: Sprite;
  private readonly spray: Sprite;

  constructor(ship: Container, art: MidwaySheet) {
    this.roll = midwayJoint(ship, art, 'roll', 0, 0, 30, 32);
    ship.addChild(this.top);
    this.top.position.set(1219, 344);
    midwayJoint(this.top, art, 'chain', 0, 0, 6, 0);
    this.top.addChild(this.tail);
    this.tail.y = 39;
    midwayJoint(this.tail, art, 'chain', 0, 0, 6, 0);
    midwayJoint(this.tail, art, 'chain', 0, 39, 6, 0);
    this.weight = midwayJoint(this.tail, art, 'handle', 0, 77, 12, 0);
    this.spray = midwayJoint(ship, art, 'plume', 1308, 657, 48, 35);
  }

  frame(t: number) {
    const trip =
      ease.inQuad((t - 1.47) / 0.64) - ease.outBack((t - 2.11) / 0.31);
    const whiplash = midwayArc(t - 2.11, 1.37);
    const pendulum =
      Math.sin(t * ((8 * Math.PI) / 7.15)) * 0.076 +
      0.35 * Math.sin((t - 2.11) * 11.4) * whiplash;
    this.top.rotation = pendulum + 0.21 * trip;
    this.tail.rotation =
      0.15 * Math.sin(t * ((12 * Math.PI) / 7.15)) +
      0.23 * Math.sin(19.1 * t) * whiplash;
    this.tail.scale.y = 0.93 + 0.34 * trip;
    this.weight.rotation = -0.6 * this.tail.rotation;
    const drift = this.top.rotation + this.tail.rotation;
    const start =
      1219 -
      39 * Math.sin(this.top.rotation) -
      97 * this.tail.scale.y * Math.sin(drift);
    const end =
      344 +
      39 * Math.cos(this.top.rotation) +
      97 * this.tail.scale.y * Math.cos(drift);
    const catchUp = ease.linear((t - 0.48) / 1.03);
    const launch = ease.outQuad(catchUp * 5.1);
    const fly = ease.linear((t - 2.11) / 1.29);
    const lift = midwayArc(catchUp, 1);
    const leap = midwayArc(fly, 1);
    const release = ease.outQuad(fly * 6);
    const sink = ease.inQuad((t - 3.31) / 0.14);
    this.roll.visible = launch > 0 && sink < 1;
    this.roll.x =
      1132 + catchUp * (start - 1132) + release * (1195 - start) + 113 * fly;
    this.roll.y =
      277 +
      (end - 290) * catchUp -
      115 * lift +
      (489 - end) * release +
      181 * fly -
      192 * leap;
    this.roll.rotation = -4 * lift + 14 * fly + pendulum;
    this.roll.scale.set(launch * 1.1 * (1 - sink));
    const crash = midwayArc(t - 3.31, 0.61);
    this.spray.visible = crash > 0;
    this.spray.scale.set(1.1 * crash, 1.42 * crash);
  }
}

class Plunger {
  private readonly shot: Sprite;
  private readonly port: Sprite;
  private readonly wake: Sprite;
  private readonly x: number;
  private readonly range: number;

  constructor(ship: Container, art: MidwaySheet, i: number) {
    this.x = 878 + 37 * i;
    this.range = 349 + 56 * i;
    this.port = midwayJoint(ship, art, 'port', this.x, 620, 10, 15);
    this.shot = midwayJoint(ship, art, 'plunger', 0, 0, 26, 24);
    this.wake = midwayJoint(
      ship,
      art,
      'plume',
      this.x - this.range,
      659,
      48,
      35,
    );
  }

  fire(t: number) {
    const u = ease.linear(t / 1.17);
    const h = midwayArc(u, 1);
    const recoil = midwayArc(t + 0.03, 0.29);
    this.port.x = this.x + 3 * recoil;
    this.port.scale.set(1 + 0.31 * recoil, 1 - 0.16 * recoil);
    this.shot.visible = h > 0;
    this.shot.position.set(
      this.x - this.range * u,
      617 + 46 * u - (115 + 0.08 * this.range) * h,
    );
    this.shot.rotation = 3.93 - 1.75 * u;
    this.shot.scale.set(
      (0.4 + 0.5 * ease.outQuad(7 * u)) *
        (1 - ease.inQuad((u - 0.925) / 0.075)),
    );
    const hit = midwayArc(t - 1.1, 0.63);
    this.wake.visible = hit > 0;
    this.wake.scale.set(-1.31 * hit, 1.31 * hit);
  }
}

/** The flush swings the lid toward the bow and fires a three-plunger broadside. */
export class PorcelainFleet {
  readonly view = new Container({ label: 'Burial at Cistern' });
  private readonly ship = this.view.addChild(
    new Container({ label: 'galleon' }),
  );
  private readonly cloth: Pennant[];
  private readonly latch: Ballcock;
  private readonly lid: Sprite;
  private readonly portside: Sprite;
  private readonly starboard: Sprite;
  private readonly shots: Plunger[] = [];
  private readonly wakes: Sprite[] = [];

  constructor(art: MidwaySheet) {
    this.ship.pivot.set(920, 660);
    midwayJoint(this.ship, art, 'hull', 598, 237);
    this.latch = new Ballcock(this.ship, art);
    this.cloth = [
      new Pennant(this.ship, art, 726.5, 383, 0.54),
      new Pennant(this.ship, art, 859, 269, 0.69),
      new Pennant(this.ship, art, 1134, 196, 1.11),
    ];
    this.lid = midwayJoint(this.ship, art, 'lid', 985, 471, 83, 224);
    this.portside = midwayJoint(this.ship, art, 'plunger', 840, 464, 47, 25);
    this.portside.label = 'port pump';
    this.starboard = midwayJoint(this.ship, art, 'plunger', 923, 465, 47, 25);
    this.starboard.label = 'starboard pump';
    midwayJoint(this.ship, art, 'hinge', 767, 467);
    for (let i = 0; i < 3; i++) this.shots.push(new Plunger(this.ship, art, i));
    for (let i = 0; i < 5; i++)
      this.wakes.push(midwayJoint(this.view, art, 'wake', 0, 0, 70, 10));
  }

  private pumps(w: MidwayWreck | null, slam: number) {
    this.portside.visible = this.starboard.visible = w !== null;
    if (!w) return slam;
    const height = (1.68 + 0.35 * w.power) * w.entered;
    this.portside.rotation = 1.98 + 0.3 * w.left.pulse - 0.42 * w.impact;
    this.starboard.rotation = 1.21 - 0.3 * w.right.pulse + 0.42 * w.impact;
    this.portside.scale.set(
      height * (1 - 0.46 * w.left.pulse),
      1.07 * w.entered,
    );
    this.starboard.scale.set(
      height * (1 - 0.46 * w.right.pulse),
      1.07 * w.entered,
    );
    return w.mix(slam, 0.92 + 0.05 * w.lift);
  }

  /** Finish any volley already in flight before the two jammed pumps take over. */
  private broadside(time: number, w: MidwayWreck | null) {
    const onset = ((time - (w?.elapsed ?? 0)) % 7.15) - 2.96;
    if (!w) return onset;
    const advance = onset >= -0.49 && onset < 2.51 ? onset + 0.49 : 0;
    return ((advance + w.elapsed) % 3.91) - 0.49;
  }

  /** Foreshorten the leading edge into a sliver as the lid comes down. @hot */
  frame(time: number, tier: Tier, wreck: MidwayWreck | null) {
    const t = time % 7.15;
    this.latch.frame(t);
    const fall =
      ease.inQuad((t - 2.11) / 0.84) -
      0.1 * midwayArc(t - 2.95, 0.22) -
      ease.smoothstep((t - 4.49) / 1.47);
    const slam = this.pumps(wreck, fall);
    this.lid.rotation = -1.548 * slam;
    this.lid.scale.set(1 - 0.78 * slam, 1 - 0.081 * slam);
    const heave = midwayArc(t - 2.93, 0.83) + (wreck?.lift ?? 0) * 0.47;
    this.ship.rotation = 0.0104 * Math.sin(time * 1.7) - 0.009 * heave;
    this.ship.position.set(
      920 + 6 * Math.sin(time * 1.04) + 4 * heave,
      660 + 1.69 * Math.sin(time * 2.17) + 1.7 * heave,
    );
    for (let i = 0; i < this.cloth.length; i++)
      this.cloth[i]?.wave(time * 6.2 - i * 0.86);
    const volley = this.broadside(time, wreck);
    for (let i = 0; i < this.shots.length; i++)
      this.shots[i]?.fire(volley - 0.34 * i);
    for (let i = 0; i < this.wakes.length; i++) {
      const wake = this.wakes[i];
      if (!wake) continue;
      const u = (i * 0.2 + time * 0.19) % 1;
      wake.visible = tier < 2 || i % 2 === 0;
      wake.position.set(713 + 524 * u, 660.5 + 1.4 * Math.sin(u * 17.4));
      wake.scale.set(0.81 + 0.66 * midwayArc(u, 1), 1.17 * midwayArc(u, 1));
    }
  }
}
