import { Container, type Sprite } from 'pixi.js';
import { ease, type Tier } from '../../../../../../packages/core/src/index';
import type { MidwaySheet } from './pages';
import type { MidwayWreck } from './wreck';
import { midwayArc, midwayJoint, midwayMount } from './mechanism';

const MOUTH = 4.36;

/** Runs under the ribs on the rear incline and then in front of them on the return. */
class Lifeguard {
  readonly view = new Container({ label: 'lifeguard' });
  private readonly head: Container;
  private readonly cap: Sprite;
  private readonly arm: Sprite;

  constructor(art: MidwaySheet) {
    this.arm = midwayJoint(this.view, art, 'arm', 11, -8, 23, 40);
    midwayJoint(this.view, art, 'bones', 0, 0, 34, 38);
    this.head = midwayMount(this.view, art, 'skull', 0, -9, 37, 60);
    this.head.scale.set(0.77);
    this.cap = midwayJoint(this.head, art, 'cap', 32, 15, 22, 32);
  }

  loseHead(w: MidwayWreck | null) {
    this.head.scale.set(0.77 * (1 - (w?.entered ?? 0)));
    if (w) this.arm.rotation += 0.61 * w.swing;
  }

  private turn(a: number) {
    const u = (a - 2.03) / 0.68;
    const theta = u * Math.PI;
    const bank = Math.sin(theta);
    this.view.position.set(341 - 52 * bank, 428 - 37 * Math.cos(theta));
    const yaw = u < 0.5 ? 1 : -1;
    this.view.scale.set(yaw * (0.63 - 0.23 * bank + 0.1 * u), 0.63 + 0.1 * u);
    this.view.rotation = 0.31 * bank;
    this.view.zIndex = u < 0.5 ? 0 : 2;
  }

  /** The rider picks up speed to the right as the near track gets steeper. */
  private rush(t: number) {
    const u = (t - 2.71) / (MOUTH - 2.71);
    const x = 341 + 470 * u + 141 * u * u;
    const y = 465 + 144 * u - 91 * u * u + 45 * u * u * u;
    const size = 0.73 + 0.18 * u;
    this.view.position.set(x, y);
    this.view.scale.set(-size, size);
    this.view.rotation = 0.19 - 0.1 * Math.sin(u * Math.PI);
    this.view.zIndex = 2;
  }

  frame(t: number) {
    this.view.visible = t < MOUTH;
    if (!this.view.visible) return;
    if (t < 2.03) {
      const u = 1 - t / 2.03;
      this.view.position.set(341 + 508 * u + 76 * u * u, 391 + 77 * u * u);
      const size = 0.63 - 0.09 * u;
      this.view.scale.set(size);
      this.view.rotation = 0.17 * u;
      this.view.zIndex = 0;
    } else if (t < 2.71) this.turn(t);
    else this.rush(t);
    const brace = midwayArc(t - 3.47, 0.86);
    this.arm.rotation = 0.67 * Math.sin(t * 10.8) + 0.95 * brace;
    this.head.rotation = -0.29 * Math.cos(t * 6) - 0.55 * brace;
    this.cap.y = 14 + 2 * Math.sin(t * 9) - 12 * brace;
    this.cap.rotation = 0.22 * Math.cos(t * 8);
  }
}

/** Only the duck makes it out of the jaws. */
class Washout {
  readonly view = new Container({ label: 'abandoned tube' });
  private readonly duck: Sprite;
  private readonly skull: Container;
  private readonly helmet: Sprite;
  private readonly pools: Sprite[] = [];
  private readonly splash: Sprite;
  private readonly drops: Sprite[] = [];

  constructor(layer: Container, art: MidwaySheet) {
    midwayJoint(this.view, art, 'ring', 0, 0, 31, 31);
    this.duck = midwayJoint(this.view, art, 'duck', -19, 1, 27, 35);
    this.skull = midwayMount(layer, art, 'skull', 957, 474, 35, 33);
    this.helmet = midwayJoint(this.skull, art, 'cap', 35, 9, 22, 31);
    this.splash = midwayJoint(layer, art, 'spray', 1094, 644, 38, 27);
    for (let i = 0; i < 2; i++)
      this.pools.push(midwayJoint(layer, art, 'ripple', 0, 0, 50, 9));
    for (let i = 0; i < 7; i++)
      this.drops.push(midwayJoint(layer, art, 'wet', 0, 0, 10, 10));
  }

  private tube(t: number) {
    const chute = ease.linear(t / 0.34);
    const glide = ease.linear((t - 0.34) / 1.86);
    const bounce = midwayArc(t - 0.34, 0.72) + 0.31 * midwayArc(t - 1.06, 0.48);
    const sink = ease.smoothstep((t - 1.73) / 0.47);
    this.view.visible = t > 0 && sink < 1;
    this.view.position.set(
      986 + 107 * chute + 212 * ease.outQuad(glide),
      550 + 86 * chute * chute - 63 * bounce + 16 * glide,
    );
    this.view.scale.set(-0.76, 0.76 * (1 - sink));
    this.view.rotation =
      0.75 * chute * (1 - ease.linear((t - 0.34) / 0.31)) - 0.54 * bounce;
    this.duck.rotation = 0.47 * Math.sin(t * 13) * bounce;
    const peek = midwayArc(t - 0.05, 1.67);
    this.skull.visible = peek > 0;
    this.skull.position.set(955 + 4 * Math.sin(t * 9), 479 - 5 * peek);
    this.skull.rotation = 0.53 * Math.sin(t * 6);
    this.skull.scale.set(-0.52 * peek, 0.51 * peek);
  }

  lodge(w: MidwayWreck) {
    this.helmet.visible = true;
    this.helmet.y = 11 - 17 * w.left.pulse - 24 * w.impact;
    this.helmet.rotation = -0.36 * w.left.pulse;
    this.skull.visible = true;
    const k = w.mix(this.skull.scale.y, 0.75);
    this.skull.scale.set(-k, k);
    this.skull.rotation = w.mix(this.skull.rotation, -0.22 + 0.6 * w.swing);
    this.skull.y = w.mix(this.skull.y, 472 - 8 * w.lift);
    if (!this.view.visible) {
      this.view.position.set(968, 551);
      this.view.scale.set(0);
    }
    this.view.visible = true;
    this.view.x = w.mix(this.view.x, 1021 + 16 * w.right.pulse);
    this.view.y = w.mix(this.view.y, 559 - 13 * w.lift);
    this.view.rotation = w.mix(this.view.rotation, 0.24 + 0.37 * w.right.pulse);
    this.view.scale.set(
      w.mix(this.view.scale.x, -0.98),
      w.mix(this.view.scale.y, 0.89),
    );
    this.duck.rotation = 0.38 * Math.sin(w.elapsed * 6) + 0.54 * w.right.pulse;
    this.splash.scale.set(1 + w.left.pulse, 1.2 + w.lift);
  }

  private burst(t: number, tier: Tier) {
    const splash = midwayArc(t, 0.51);
    this.splash.scale.set(0.9 + 0.45 * splash, 1 + 1.14 * splash);
    for (let i = 0; i < this.drops.length; i++) {
      const drop = this.drops[i];
      if (!drop) continue;
      const u = (t - i * 0.013) / (0.43 + 0.12 * (i % 3));
      const h = midwayArc(u, 1);
      drop.visible = h > 0 && (tier < 2 || i % 2 === 0);
      if (!drop.visible) continue;
      drop.position.set(1094 + u * (i - 2) * 27, 642 - h * (43 + 17 * (i % 3)));
      drop.scale.set(0.35 * h, 0.55 * h);
      drop.rotation = 0.26 * i + 2.7 * u;
    }
  }

  frame(t: number, tier: Tier, entry: number) {
    this.helmet.visible = false;
    this.tube(entry);
    this.burst(t - 0.34, tier);
    for (let i = 0; i < this.pools.length; i++) {
      const ring = this.pools[i];
      if (!ring) continue;
      const u = ease.linear((t - 0.32 - i * 0.73) / 1.09);
      ring.visible = u > 0 && u < 1;
      ring.position.set(1094 + 130 * i, 647 + 5 * u);
      ring.scale.set(0.35 + 1.45 * u, 0.76 * midwayArc(u, 1));
    }
  }
}

/** The canopy, near rail, skull and mouth are four separate occluding surfaces. */
export class FuneraryFlume {
  readonly view = new Container({ label: 'Dead Man’s Flume' });
  private readonly rider: Lifeguard;
  private readonly wash: Washout;
  private readonly streams: Sprite[] = [];

  constructor(art: MidwaySheet) {
    const lane = this.view.addChild(new Container());
    this.rider = new Lifeguard(art);
    lane.addChild(this.rider.view);
    midwayJoint(lane, art, 'ribs', 414, 326).zIndex = 1;
    midwayJoint(this.view, art, 'canopy', 256, 337);
    midwayJoint(this.view, art, 'curve', 258, 377);
    midwayJoint(this.view, art, 'rail', 439, 475);
    const plume = this.view.addChild(new Container());
    midwayJoint(this.view, art, 'jaw', 862, 426);
    this.wash = new Washout(this.view, art);
    plume.addChild(this.wash.view);
    for (let i = 0; i < 6; i++)
      this.streams.push(midwayJoint(this.view, art, 'jet', 0, 0, 46, 24));
  }

  /** Highlights curve down through the teeth faster than the boat. @hot */
  frame(time: number, tier: Tier, wreck: MidwayWreck | null) {
    const t = time % 6.83;
    this.rider.frame(t);
    this.rider.loseHead(wreck);
    const entry = wreck ? Math.max(0, time - wreck.elapsed) % 6.83 : t;
    this.wash.frame(t - MOUTH, tier, entry - MOUTH);
    if (wreck) this.wash.lodge(wreck);
    for (let i = 0; i < this.streams.length; i++) {
      const jet = this.streams[i];
      if (!jet) continue;
      const u = (time * 1.28 + i / 6) % 1;
      const h = midwayArc(u, 1) * (1 + 0.4 * (wreck?.lift ?? 0));
      jet.visible = tier < 2 || i % 2 === 0;
      jet.position.set(965 + 138 * u + (i % 2) * 8, 536 + 28 * u + 75 * u * u);
      jet.scale.set(h * 0.64, h * 0.91);
      jet.rotation = -0.37 + 0.76 * u;
    }
  }
}
