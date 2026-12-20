import { Container, Graphics, Point, Sprite, Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import type { SlingPose } from './blocking';

const INK = 0x210f26;
const PITCH = 10.5;
const LINKS = 40;
const SAMPLES = 32;

function clasp() {
  const cuff = new Graphics({ label: 'hoof clasp' });
  for (const [width, color] of [
    [11, INK],
    [7, 0xc33360],
    [4, 0xffc234],
  ] as const) {
    cuff.ellipse(0, 0, 21, 13).stroke({ width, color });
  }
  return cuff
    .roundRect(-9, 6, 18, 13, 3)
    .fill(INK)
    .roundRect(-6, 8, 12, 8, 2)
    .fill(0x26eeff)
    .rect(-3, 8, 4, 8)
    .fill(0xffffff);
}

class Link {
  readonly backing: Sprite;
  readonly cartridge: Sprite;

  constructor(art: FuryArt, spine: Container, brass: Container) {
    const backing = spine.addChild(new Sprite(Texture.WHITE));
    backing.anchor.set(0.5);
    backing.tint = INK;
    const round = brass.addChild(new Sprite(art.gunner(11)));
    round.anchor.set(0.5, 0.61);
    round.label = 'sling cartridge';
    this.backing = backing;
    this.cartridge = round;
  }

  place(a: Point, b: Point, d: number, u: number) {
    const { backing, cartridge } = this;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const span = Math.max(0.0001, Math.hypot(dx, dy));
    const bias = d / span;
    backing.position.set(a.x + dx * bias, a.y + dy * bias);
    backing.scale.set(1.15 * PITCH * u, 11 * u);
    backing.rotation = Math.atan2(dy, dx);
    cartridge.position.copyFrom(backing.position);
    cartridge.rotation = backing.rotation;
    cartridge.scale.set(0.093 * u);
    backing.visible = cartridge.visible = true;
  }
}

/** The hoop catches Buttercup's hock. The feed pays out from the buckle under tension. */
export class AmmoSling {
  private readonly links;
  private readonly path = Array.from(
    { length: SAMPLES + 1 },
    () => new Point(),
  );
  private readonly cuff = clasp();
  private readonly snap = new Graphics({ label: 'buckle catch' })
    .poly([-6, -24, -14, -64, 0, -28, 20, -54, 12, -20, 44, -25, 23, -10])
    .fill(INK)
    .poly([-4, -22, -10, -51, 1, -22, 15, -41, 8, -15, 35, -21, 20, -7])
    .fill(0xfff664);

  constructor(art: FuryArt, scene: Container) {
    const spine = new Container();
    const brass = new Container();
    this.links = Array.from(
      { length: LINKS },
      () => new Link(art, spine, brass),
    );
    scene.addChild(spine, brass, this.cuff, this.snap);
  }

  private hitch(p: SlingPose, buckle: Point) {
    const { tick, unit, side } = p;
    const catchAt = ease.smoothstep((tick - 77) / 22);
    const slip = ease.outCubic((tick - 196) / 26);
    const loose = 1 - catchAt + slip;
    const lead = 87 - 42 * p.narrow + 11 * Math.sin(0.139 * tick) + 8 * p.kick;
    const x = buckle.x + side * (1 - 2 * slip) * unit * lead;
    const y =
      buckle.y +
      unit *
        (43 +
          22 * p.narrow +
          15 * Math.sin(0.1 * tick) -
          (31 - 17 * p.narrow) * p.kick);
    this.cuff.position.set(
      p.hoofX + (x - p.hoofX) * loose,
      p.hoofY + (y - p.hoofY) * loose,
    );
    this.cuff.rotation =
      side * (0.38 + 0.54 * loose * Math.sin(0.12 * tick) + p.release * 9);
    this.cuff.scale.set(side * unit, unit);
    this.snap.visible = tick >= 98 && tick < 110;
    this.snap.position.copyFrom(this.cuff.position);
    this.snap.scale.set(side * unit, unit);
    this.snap.alpha = 1 - ease.smoothstep((tick - 102) / 8);
    return loose;
  }

  // A sagging chain draws straight when the link between actor and hock goes taut.
  private bend(p: SlingPose, buckle: Point, loose: number) {
    const dx = buckle.x - this.cuff.x,
      dy = buckle.y - this.cuff.y;
    const distance = Math.hypot(dx, dy);
    const slack = Math.max(0, 170 * p.unit - distance);
    const drop = 0.33 * Math.sqrt(slack * (slack + 2 * distance));
    // The catch draws sideways under the chin before the rest of the feed swings up.
    const sweep =
      (1 - loose) * p.swing * Math.min(1, distance / (270 * p.unit));
    let length = 0;
    for (let i = 0; i <= SAMPLES; i++) {
      const at = this.path[i],
        last = this.path[i - 1];
      if (!at) continue;
      const s = i / SAMPLES;
      const bow = 4 * s * (1 - s);
      const ripple = Math.sin(5 * s - 0.19 * p.tick);
      const lag = p.unit * bow * (8 * loose * ripple + 67 * p.flight);
      const sag = bow * (drop + 4 * p.unit * loose * ripple);
      const curl = 0.227 * bow * sweep;
      at.x = this.cuff.x + dx * (s + curl) + p.side * lag;
      at.y = Math.min(
        p.ground + 7 * p.unit,
        this.cuff.y + dy * (s - curl) + sag,
      );
      if (last) length += Math.hypot(at.x - last.x, at.y - last.y);
    }
    return length;
  }

  /** Equal arc length spacing keeps the brass rigid, even while the loose end whips. */
  draw(p: SlingPose, buckle: Point) {
    const loose = this.hitch(p, buckle);
    const length = this.bend(p, buckle, loose);
    const u = Math.max(p.unit, length / (LINKS * PITCH));
    let next = PITCH * 0.5 * u;
    let count = 0;
    for (let i = 1; i < this.path.length; i++) {
      const a = this.path[i - 1],
        b = this.path[i];
      if (!a || !b) continue;
      const span = Math.hypot(b.x - a.x, b.y - a.y);
      while (next < span) {
        this.links[count++]?.place(a, b, next, u);
        next += PITCH * u;
      }
      next -= span;
    }
    for (let i = count; i < this.links.length; i++) {
      const link = this.links[i];
      if (link) link.backing.visible = link.cartridge.visible = false;
    }
  }
}
