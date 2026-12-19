import { Container, Sprite, type Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { TornNave } from './split';
import { VenueTube } from './tube';
import { stuntProp } from '../../gear/acts';
import { costumePath } from '../../players/program';
import { midwayArc } from '../midway/mechanism';
import type { Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import type { PaintSource } from '../paint-grid';
import type { VenueImpact } from '../venues/response';

class Friar {
  private readonly body = new Container({ label: 'worm friar' });
  private readonly tail;
  private readonly habit;
  private readonly prayer;
  private readonly head;
  private readonly calm;
  private readonly panic;
  private readonly arm;
  private readonly side;
  private readonly pull;
  private eye = 0;
  private elbow = 0;
  private thumb = 0;
  reach = 0;
  shove = 0;

  constructor(layer: Container, art: FuryArt, side: Side) {
    this.side = side;
    this.pull = stuntProp(art, 'ringpull', layer, 11, 85, 'zip pull');
    this.pull.anchor.set(0.5, 0.23);
    layer.addChild(this.body);
    this.tail = stuntProp(art, 'acid', this.body, 6, 81, 'squirm');
    this.tail.anchor.set(0.34, 0.55);
    this.habit = stuntProp(art, 'acid', this.body, 4, 105, 'habit');
    this.calm = art.cutout('acid', 5);
    this.panic = art.cutout('ringpull', 9);
    this.head = stuntProp(art, 'acid', this.body, 5, 96, 'horrified friar');
    this.head.anchor.set(0.64, 0.79);
    this.prayer = stuntProp(art, 'acid', this.body, 7, 65, 'prayer');
    this.arm = stuntProp(art, 'ringpull', layer, 10, 79, 'stuffing sleeve');
    this.arm.anchor.set(0.85, 0.48);
  }

  /** Alternate fast pushes with slower reaches back for the next handful. @hot */
  pose(t: number, w: VenueImpact, span: number, rip: number) {
    const side = this.side;
    const delay = side === 1 ? 0.14 : 0;
    const upset = ease.outQuad((w.elapsed - delay) / 0.36);
    const effort = w.hit * 0.57 + 0.48 * w.sway * side;
    const lap = (t * 2.62 + delay * 3.1) % 1;
    const panic = 1 - ease.smoothstep((w.age() - 0.64) / 1.79);
    const catchUp = Math.sin(4.5 * t + side);
    const shove =
      ease.outQuad(lap / 0.32) - ease.smoothstep((lap - 0.39) / 0.61);
    this.shove = upset * rip * (0.23 + (shove - 0.23) * panic) * (1 - effort);
    const tug = ease.linear(effort);
    const size = ease.linear(0.086 * (w.steps + w.winding * side));
    this.reach =
      w.hold *
      (27 +
        21 * span +
        rip * (60 + 39 * size + 53 * tug + 35 * span - 24 * this.shove));
    const armX = side * (166 + 91 * span - 39 * this.shove + 22 * tug);
    const lift = 9 * Math.sin(9 * t) * upset;
    this.body.position.set(
      armX,
      -101 - 13 * upset - 21 * tug + 11 * this.shove + lift,
    );
    this.body.scale.x = side;
    this.body.rotation =
      side * (0.12 * catchUp - 0.39 * this.shove + 0.37 * tug);
    this.head.texture = upset > 0.15 ? this.panic : this.calm;
    this.head.position.set(-7, -31 + 3 * catchUp);
    this.head.rotation = -0.16 * catchUp - 0.42 * tug + 0.26 * this.shove;
    this.tail.position.set(13, 32);
    this.tail.rotation = -0.28 * catchUp + 0.23 * Math.sin(19 * t) * upset;
    this.habit.rotation = -0.07 * catchUp;
    this.prayer.visible = upset <= 0.15;
    this.prayer.position.set(-12, 3);
    this.prayer.rotation = 0.11 * catchUp;
    this.arm.visible = !this.prayer.visible;
    this.pull.visible = this.reach > 1;
    this.pull.position.set(side * this.reach, -161);
    this.pull.rotation = side * (-0.33 + 0.79 * tug + 0.41 * this.shove);
    this.pull.scale.set(0.59 * ease.outQuad(w.elapsed / 0.24));
    this.grab(w, span, tug);
  }

  private grab(w: VenueImpact, span: number, tug: number) {
    const side = this.side;
    this.elbow = side * (96 + 52 * span + 39 * tug - 42 * this.shove);
    this.thumb =
      -98 - 58 * this.shove + 11 * tug - 22 * midwayArc(w.elapsed, 0.46);
    this.eye = this.pull.x - Math.sin(this.pull.rotation) * 43;
    const dx = this.elbow - this.body.x;
    const dy = this.thumb - this.body.y;
    this.arm.position.copyFrom(this.body.position);
    this.arm.rotation = Math.atan2(-dy, -dx);
    this.arm.scale.set(Math.hypot(dx, dy) / 98, side * 0.55);
  }

  /** The eye, the fingers and the fence carry three different points of the same gut. @hot */
  lace(rear: VenueTube, front: VenueTube, span: number, w: VenueImpact) {
    const index = this.side === 1 ? 0 : 1;
    const x = this.side * (94 + 41 * span);
    const y = -53 - (1 - w.hold) * 89;
    const slide = this.pull.y + Math.cos(this.pull.rotation) * 43;
    const bulge = 1 - this.shove;
    const size = 14 * ease.outQuad(w.elapsed / 0.23);
    rear.wind(
      index * 2,
      this.eye,
      slide,
      this.elbow - this.side * 81 * bulge,
      -186 - 14 * bulge,
      this.elbow,
      this.thumb,
      size,
    );
    rear.wind(
      index * 2 + 1,
      this.elbow,
      this.thumb,
      this.elbow + 52 * this.side,
      -40,
      x,
      y,
      size,
    );
    front.wind(
      index,
      x,
      y,
      this.side * 58,
      -13 - 24 * bulge,
      0,
      -74 - 44 * w.hit,
      size * 1.17,
    );
  }
}

class Choirboy {
  private readonly view = new Container({ label: 'gut flora' });
  private readonly tongue;
  private readonly left;
  private readonly right;
  private readonly spit;

  constructor(layer: Container, art: FuryArt) {
    layer.addChild(this.view);
    stuntProp(art, 'acid', this.view, 0, 120, 'bug');
    this.left = stuntProp(art, 'acid', this.view, 1, 38, 'eye');
    this.right = stuntProp(art, 'acid', this.view, 1, 38, 'eye');
    this.tongue = stuntProp(art, 'acid', this.view, 2, 72, 'tongue');
    this.tongue.anchor.set(0.5, 0.18);
    this.spit = stuntProp(art, 'acid', this.view, 3, 34, 'drool');
  }

  frame(t: number, w: VenueImpact, shove: number, tier: number, feed: number) {
    const emerge = ease.smoothstep((feed - 0.07) / 0.33);
    this.view.visible = emerge > 0;
    if (!this.view.visible) return;
    this.view.position.set(23 * w.sway, -161 + 6 * Math.sin(7 * t));
    this.view.scale.set(emerge, emerge * (0.92 - 0.41 * shove + 0.31 * w.hit));
    this.view.rotation = -0.53 * w.sway;
    this.left.position.set(-22, -12);
    this.right.position.set(17, -21);
    this.left.rotation = w.steps + 0.17 * Math.cos(6 * t);
    this.right.rotation = -1.4 * w.steps - 0.1 * Math.sin(5 * t);
    this.tongue.y = 8 - 12 * shove;
    this.tongue.rotation = 0.27 * Math.sin(t * 16) + 0.66 * w.sway;
    const age = w.age() - 0.11;
    this.spit.visible = tier < 2 && age >= 0 && age < 0.43;
    if (this.spit.visible) {
      const u = age / 0.43;
      this.spit.position.set(u * 47, 46 + 64 * u * u);
      this.spit.scale.set(0.25 * midwayArc(u, 1));
    }
  }
}

/** The monks catch both ends on the rail and fight the same open zip from opposite sides. */
export class Unravelling {
  readonly view = new Container({ label: 'split intestine' });
  readonly ready = 0.4;
  private readonly left;
  private readonly right;
  private readonly altar;
  private readonly rear;
  private readonly front;
  private readonly rail;
  private readonly choir;

  constructor(art: FuryArt, panel: PaintSource) {
    const page: Texture = art.get(costumePath('ringpull'));
    this.altar = new TornNave(this.view, panel, page);
    this.choir = new Choirboy(this.view, art);
    this.rear = new VenueTube(this.view, page, 4, 'gut-string');
    this.left = new Friar(this.view, art, -1);
    this.right = new Friar(this.view, art, 1);
    this.rail = this.view.addChild(new Sprite(art.rail('gut')));
    this.rail.anchor.set(0.5);
    this.rail.label = 'knotted fence';
    this.front = new VenueTube(this.view, page, 2, 'gut-string');
  }

  /** A second blow can yank the whole string out of the friars' hands again. @hot */
  frame(t: number, feed: number, w: VenueImpact, span: number, tier: number) {
    const rip = ease.outQuad(feed / 0.29);
    this.left.pose(t, w, span, rip);
    this.right.pose(t, w, span, rip);
    const stuff = 0.5 * (this.left.shove + this.right.shove);
    const opening =
      w.hold * (9 + rip * (34 - 24 * stuff + 18 * w.hit + 9 * w.weight));
    this.altar.frame(this.left.reach, this.right.reach, span, opening, w.sway);
    this.rail.position.set(0, -40 + 6 * w.hit);
    this.rail.scale.set(0.44 + 0.22 * span, 0.89);
    this.choir.frame(t, w, stuff, tier, feed);
    this.front.view.visible = w.elapsed > 0;
    this.rear.view.visible = w.elapsed > 0;
    if (w.elapsed <= 0) return;
    this.left.lace(this.rear, this.front, span, w);
    this.right.lace(this.rear, this.front, span, w);
    this.rail.rotation = 0.02 * w.sway * ease.outQuad(feed / 0.11);
  }
}
