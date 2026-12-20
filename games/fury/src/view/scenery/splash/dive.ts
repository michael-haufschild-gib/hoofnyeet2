import { Container, Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { pictureOf, stuntProp } from '../../gear/acts';
import { costumePath } from '../../players/program';
import { midwayArc } from '../midway/mechanism';
import type { VenueImpact } from '../venues/response';
import { ventImpulse } from '../vents/marks';

// First a galloping horse, then a suit for a lifeguard. Keep the shoulder
// pivots through the turn so the skull really seats on the new neck.
const SUIT = [
  // cell, size, pivot, first joint, last joint, rest angle
  [10, 73, 72, 19, -33, -8, -36, 22, 0.51],
  [10, 65, 72, 19, 18, 4, 33, 21, -0.59],
  [11, 66, 106, 24, -37, -11, -44, 19, 0.56],
  [8, 106, 72, 72, 0, 0, 0, 26, 0.02],
  [10, 81, 72, 19, -39, -5, -28, 26, 0.12],
  [10, 71, 72, 19, 23, 6, 25, 30, -0.14],
  [9, 88, 49, 127, 29, -3, 4, -27, -0.19],
] as const;
type Joint = (typeof SUIT)[number];

class LostBones {
  private readonly joint: Joint;
  private readonly part;
  private readonly index: number;

  constructor(layer: Container, cast: FuryArt, joint: Joint, index: number) {
    const [cell, size, x, y] = joint;
    this.part = stuntProp(cast, 'nightshift', layer, cell, size, 'diving bone');
    this.part.anchor.set(x / 144, y / 144);
    if (index < 2) this.part.tint = 0xcbacbc;
    if (cell === 9) this.part.label = 'borrowed skull';
    this.joint = joint;
    this.index = index;
  }

  /** The bones fold through the opening in order, each turning once in transit. @hot */
  fly(
    time: number,
    feed: number,
    hit: VenueImpact,
    horse: Pick<Container, 'x' | 'y' | 'rotation'>,
    hoop: Sprite,
    guard: Container,
  ) {
    const [, size, , , x0, y0, x1, y1, rest] = this.joint;
    const opening = ease.outQuad(hit.elapsed / 0.145);
    this.part.visible = opening > 0;
    if (!this.part.visible) return;
    const i = this.index;
    const u = ease.linear((feed - 0.061 * i) / 0.73);
    const pass = ease.smoothstep(u / 0.28);
    const launch = ease.linear((u - 0.28) / 0.72);
    const c = Math.cos(horse.rotation) * opening;
    const s = Math.sin(horse.rotation) * opening;
    const x = horse.x + c * x0 - s * y0;
    const y = horse.y + s * x0 + c * y0;
    const weight = 1 - pass;
    const bob = (i === 6 ? 28 : 0) * hit.hit;
    this.part.position.set(
      hoop.x + (x - hoop.x) * weight + (guard.x + x1 - hoop.x) * launch,
      hoop.y +
        (y - hoop.y) * weight +
        (guard.y + y1 - bob - hoop.y) * launch -
        (88 + i * 3) * midwayArc(launch, 1),
    );
    const leg = this.joint[0] === 10;
    const swing = Math.sin(15 * time + i * 2.7) * (leg ? 0.75 : 0.19);
    const turn = (i % 2 === 0 ? -1 : 1) * Math.PI * 2;
    const kick = leg ? (i % 2 === 0 ? 1 : -1) * hit.hit * 1.18 : 0;
    const target = rest + 0.29 * hit.sway + kick;
    this.part.rotation =
      horse.rotation * (1 - u) + swing * (1 - 0.76 * u) + (turn + target) * u;
    this.part.scale.set(
      (size / 144) * opening * (1 - 0.37 * midwayArc(u, 0.56)),
    );
  }
}

class RunawaySheet {
  readonly view = new Container({ label: 'the thinner swimmer' });
  private readonly head;
  private readonly cloth;
  private readonly rump;
  private readonly halo;
  private readonly quiet;
  private readonly scream;

  constructor(art: FuryArt) {
    this.quiet = art.cutout('nightshift', 5);
    this.scream = art.cutout('nightshift', 7);
    this.cloth = stuntProp(art, 'nightshift', this.view, 4, 126, 'shroud');
    this.cloth.anchor.set(0.5, 0.35);
    this.rump = stuntProp(art, 'ringpull', this.view, 2, 126, 'wrong end');
    this.head = stuntProp(art, 'nightshift', this.view, 5, 101, 'scream');
    this.head.anchor.set(0.39, 0.74);
    this.halo = stuntProp(art, 'nightshift', this.view, 6, 69, 'halo');
  }

  /** Keep looking back as the horse reverses its tail into the tube. @hot */
  frame(t: number, feed: number, w: VenueImpact, ring: Sprite, span: number) {
    const jump = midwayArc(w.elapsed, 1.09);
    const bolt = ease.outQuad(w.elapsed / 0.41);
    const dive = ease.smoothstep((w.elapsed - 0.47) / 0.61);
    const retreat = ease.smoothstep((feed - 0.53) / 0.54);
    const back = ease.smoothstep((feed - 1.06) / 0.46);
    const turn = ease.smoothstep((w.elapsed - 0.24) / 0.34);
    const crawl = Math.sin(11 * t) * dive;
    const kick = w.hit * back;
    const lunge = (168 + 97 * span) * (bolt - dive);
    this.view.position.set(
      ring.x + lunge + 72 * dive - 182 * retreat + 86 * back + 28 * kick,
      ring.y -
        37 -
        86 * jump -
        24 * dive -
        56 * midwayArc(feed - 0.53, 0.8) +
        21 * back +
        5 * crawl,
    );
    this.view.rotation =
      -0.32 * bolt - 0.56 * dive + 0.79 * retreat - 0.23 * kick;
    this.view.scale.x = 1 - 2 * turn;
    this.head.texture = w.elapsed < 0 ? this.quiet : this.scream;
    this.head.position.set(13 + 22 * retreat, -15 + 25 * back);
    this.head.rotation = 0.13 * Math.sin(5 * t) + 0.39 * dive - 0.76 * retreat;
    this.cloth.rotation = -0.16 + 0.14 * Math.sin(t * 4) - 0.66 * retreat;
    this.cloth.visible = retreat < 0.52;
    this.rump.visible = !this.cloth.visible;
    this.rump.position.set(-16 - 9 * kick, 8 + 5 * crawl);
    this.rump.rotation = 0.26 * crawl - 0.24 * kick;
    this.halo.rotation = 0.26 * Math.sin(t * 3) + turn * 2 * Math.PI + kick;
    this.halo.position.set(
      this.head.x + 8 * Math.sin(t * 4),
      this.head.y - 76 - 18 * jump - 21 * kick,
    );
  }
}

/** Both pools layer the swimmer between the painted lips of one ring. */
export function swimRim(art: FuryArt, y: 0 | 72) {
  const half = new Sprite(art.frame(costumePath('ringpull'), 0, y, 144, 72));
  half.label = y === 0 ? 'far rim' : 'near rim';
  half.anchor.set(0.5, y === 0 ? 1 : 0);
  return half;
}

/** The two halves of the float mask the divers' entry from opposite banks. */
export class HighDive {
  readonly view = new Container({ label: 'shared swim ring' });
  readonly ready = 1.07;
  private readonly far;
  private readonly near;
  private readonly guard = new Container({ label: 'swimming instructor' });
  private readonly bather;
  private readonly shock;
  private readonly whistle;
  private readonly ghost: RunawaySheet;
  private readonly horse = { x: 0, y: 0, rotation: 0 };
  private readonly bones: LostBones[];
  private readonly stray: Sprite[] = [];
  private readonly splash: Sprite[] = [];

  constructor(art: FuryArt) {
    this.far = this.view.addChild(swimRim(art, 0));
    this.bather = this.guard.addChild(pictureOf(art.fan('guardFan'), 135));
    this.shock = stuntProp(
      art,
      'ringpull',
      this.guard,
      1,
      136,
      'lifeguard panic',
    );
    this.view.addChild(this.guard);
    this.ghost = new RunawaySheet(art);
    this.view.addChild(this.ghost.view);
    this.bones = SUIT.map(
      (joint, i) => new LostBones(this.view, art, joint, i),
    );
    this.near = this.view.addChild(swimRim(art, 72));
    for (let i = 0; i < 2; i++) {
      const spout = stuntProp(art, 'ringpull', this.view, 5, 94, 'pool spray');
      spout.anchor.set(0.5, 0.97);
      this.splash.push(spout);
    }
    this.whistle = stuntProp(art, 'ringpull', this.view, 3, 48, 'last whistle');
    for (let i = 0; i < 3; i++)
      this.stray.push(
        stuntProp(art, 'nightshift', this.view, 10, 68, 'spare hoof'),
      );
  }

  private plunge(t: number, feed: number, w: VenueImpact, span: number) {
    const dive = ease.smoothstep((w.elapsed - 0.47) / 0.6);
    const jump = midwayArc(w.elapsed, 1.08);
    const spread = ease.outQuad(w.elapsed / 0.39) - dive;
    const shove = ease.smoothstep((feed - 0.61) / 0.73);
    const pulse = w.hit * dive;
    this.far.position.set(
      -46 - 29 * span - (9 + 68 * span) * shove + 18 * w.sway,
      -100 - 5 * Math.sin(t * 3) - 18 * jump - 12 * pulse,
    );
    this.far.scale.set(1.32, 0.51 + 0.63 * w.hold - 0.18 * pulse);
    this.far.rotation = 0.095 * Math.sin(t * 2) + 0.26 * w.sway;
    this.near.position.copyFrom(this.far.position);
    this.near.scale.copyFrom(this.far.scale);
    this.near.rotation = this.far.rotation;
    this.horse.x = this.far.x - (133 + 94 * span) * spread - 67 * dive;
    this.horse.y =
      this.far.y - 30 - 52 * jump - 22 * dive + dive * 4 * Math.sin(13 * t);
    this.horse.rotation = -0.18 * spread + 0.98 * dive + 0.14 * jump;
    this.ghost.frame(t, feed, w, this.far, span);
  }

  private rescue(t: number, feed: number, w: VenueImpact, span: number) {
    const surprise = ventImpulse(feed, 0.36, 0.73, 1.26);
    const depart = ease.smoothstep((feed - 0.26) / 0.74);
    const squeak = depart * w.hit;
    this.guard.position.set(
      147 + 92 * span - 61 * depart + 24 * w.sway,
      -111 + 4 * Math.sin(t * 3.1) - 25 * depart - 24 * surprise - 16 * squeak,
    );
    this.guard.rotation = -0.08 * Math.sin(4 * t) + 0.24 * w.sway;
    this.bather.visible = feed < 0.53;
    this.shock.visible = !this.bather.visible;
    this.whistle.visible = feed >= 0.53;
    this.whistle.position.set(
      this.guard.x + 75 + 47 * squeak,
      this.guard.y - 13 - 36 * surprise - 61 * squeak + 12 * Math.sin(t * 4),
    );
    this.whistle.rotation = 0.3 * Math.sin(t * 8) + 3.8 * squeak;
  }

  private spray(feed: number, w: VenueImpact) {
    const dive = ventImpulse(w.elapsed, 0.77, 1.08, 1.52);
    const slide = ventImpulse(feed, 1.03, 1.32, 1.72);
    for (let i = 0; i < 2; i++) {
      const jet = this.splash[i];
      if (!jet) continue;
      const height = Math.max(dive, slide, 0.63 * w.hit * ease.linear(feed));
      jet.visible = height > 0;
      if (!jet.visible) continue;
      const side = 2 * i - 1;
      jet.position.set(
        this.far.x + side * 66,
        this.far.y + 54 + side * this.far.rotation * 66,
      );
      jet.scale.set(side * 0.52 * height, 0.73 * height);
      jet.rotation = side * (0.64 + 0.49 * height);
    }
  }

  /** Each later hoof comes back through the same float and clouts the whistle blower. @hot */
  frame(t: number, feed: number, w: VenueImpact, span: number, tier: number) {
    this.rescue(t, feed, w, span);
    this.plunge(t, feed, w, span);
    this.spray(feed, w);
    for (const bone of this.bones)
      bone.fly(t, feed, w, this.horse, this.far, this.guard);
    const count = tier < 2 ? 3 : 2;
    for (let i = 0; i < this.stray.length; i++) {
      const fragment = this.stray[i];
      if (!fragment) continue;
      const age = w.burst(i, count);
      const u = ease.linear(age / 0.49);
      fragment.visible = feed - age > 1.02 && u > 0 && u < 1 && i < count;
      if (!fragment.visible) continue;
      fragment.position.set(
        this.far.x + (this.guard.x - this.far.x) * u,
        this.far.y - 33 * u - 106 * midwayArc(u, 1),
      );
      fragment.rotation = 7 * u;
      fragment.scale.set(0.5 * ventImpulse(u, 0, 0.33, 1));
    }
  }
}
