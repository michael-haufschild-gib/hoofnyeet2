import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryEvent, Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { pictureOf } from '../../gear/acts';
import {
  flungActor,
  type TicketHolder,
  type Remains,
} from '../../players/fall';
import type { Layout } from '../../stage';
import { BorrowedFace } from './borrowed-face';

type Kill = Extract<FuryEvent, { type: 'kill' }>;
const MEET = 0.323;
const LOSE_HEAD = MEET + 0.066;
const REJOIN = LOSE_HEAD + 0.304;
const EXIT = REJOIN + 0.151;
const DROP = 0.186;
const WINGS = 0.255;
const SPAN = EXIT + DROP;

/** Only the two victims which touched the hooves can take a curtain call. */
class Flyer implements TicketHolder {
  readonly sprite: Container;
  readonly player;
  readonly face: BorrowedFace;
  readonly side: Side;
  readonly home: {
    x: number;
    y: number;
    angle: number;
    sx: number;
    sy: number;
  };
  readonly catchArc = 8;
  private readonly size: number;
  private readonly stop: number;
  private done = false;
  catch?: TicketHolder['catch'];

  constructor(
    art: FuryArt,
    layer: Container,
    ev: Kill,
    skin: Remains,
    player: NonNullable<Remains['player']>,
    twin: boolean,
  ) {
    this.sprite = layer.addChild(flungActor(skin));
    this.player = player;
    this.side = ev.side;
    this.home = {
      x: skin.x,
      y: skin.y,
      angle: this.sprite.rotation,
      sx: this.sprite.scale.x,
      sy: this.sprite.scale.y,
    };
    this.face = new BorrowedFace(art, ev.actor, player, twin);
    layer.addChild(this.face.view).visible = false;
    this.size = Math.min(0.95, 82 / Math.max(1, this.home.sy * 100));
    const reach = this.face.centre.x * this.home.sx * this.size * -ev.side;
    this.stop = Math.max(20, Math.min(54, reach + this.face.width * 0.265));
  }

  private lift(age: number, span: number, y: number) {
    const k = ease.linear(age / MEET);
    const side = this.side;
    const wing = Math.min(0.67 * span, 235);
    const past = 1 - k;
    const x =
      side * this.home.x * past * past +
      2 * wing * k * past +
      this.stop * k * k +
      42 * Math.sin(Math.PI * k);
    const squash = ease.outCubic((age - MEET + 0.007) / 0.041);
    const size = 1 - (1 - this.size) * k;
    const sx = 1 - 0.42 * squash;
    const sy = size * (1 + 0.28 * squash);
    const forehead = Math.max(
      -22,
      Math.min(22, -11 - this.face.centre.y * this.home.sy * sy),
    );
    this.sprite.position.set(
      side * x * sx,
      this.home.y + (y - this.home.y) * ease.outQuad(k) + forehead * k * k,
    );
    this.sprite.scale.set(this.home.sx * size * sx, this.home.sy * sy);
    this.sprite.rotation =
      this.home.angle * past +
      side * (0.92 * Math.sin(Math.PI * 2 * k) - 0.1 * squash);
  }

  private bounce(age: number, span: number, y: number) {
    const k = ease.outCubic((age - LOSE_HEAD) / 0.175);
    const ring = Math.sin(Math.PI * ease.linear((age - LOSE_HEAD) / 0.289));
    const spring =
      Math.sin(41 * (age - REJOIN)) * (1 - ease.linear((age - REJOIN) / 0.15));
    const compress = age > REJOIN ? 0.31 * spring : 0;
    const drop = ease.inQuad((age - EXIT) / DROP);
    const escape = ease.linear((age - SPAN) / WINGS);
    const reach = Math.min(0.35 * span, 123);
    const target = Math.min(span * 0.255, 89);
    const x =
      target +
      (reach - target) * drop +
      57 * escape +
      (span + 72 - reach) * escape * escape;
    const z = y + (-167 - y) * drop + 11 * ring + 87 * escape * escape;
    const roll =
      this.side * (0.18 * ring + compress * 0.54 - drop * 1.55 - escape * 4.65);
    const along = 1 - k;
    if (k < 1) this.lift(LOSE_HEAD, span, y);
    this.sprite.position.set(
      this.sprite.x * along + this.side * x * k,
      this.sprite.y * along + z * k,
    );
    this.sprite.rotation = this.sprite.rotation * along + roll * k;
    this.sprite.scale.set(
      this.sprite.scale.x * along +
        this.home.sx * this.size * (1 + compress) * k,
      this.sprite.scale.y * along +
        this.home.sy * this.size * (1 - compress) * k,
    );
  }

  pose(age: number, span: number, y: number) {
    if (this.done) return;
    this.player.flail(0.14 + age * (4.4 - 1.28 * age) + this.side * 0.2);
    if (age < LOSE_HEAD) this.lift(age, span, y);
    else this.bounce(age, span, y);
  }

  /** A short catch and a long flight offstage can belong to the same pair. */
  land(age: number) {
    if (this.done) return true;
    if (age < SPAN || (!this.catch && age < SPAN + WINGS)) return false;
    this.done = true;
    if (this.catch) this.catch(this);
    else this.sprite.destroy();
    return true;
  }
}

function crest(layout: Layout) {
  const room = (layout.ground - layout.sky.bottom) / layout.zoom;
  return -Math.max(192, Math.min(258, room - 59));
}

class Pair {
  readonly view = new Container({ label: 'head-on' });
  private readonly a: Kill;
  private readonly b: Kill;
  private readonly queued: number;
  private west: Flyer | null = null;
  private east: Flyer | null = null;
  private born: number | null = null;
  private heads: 'worn' | 'loose' | 'swapped' = 'worn';
  private star: Sprite | null = null;
  strike = 0;

  constructor(a: Kill, b: Kill, time: number) {
    this.a = a;
    this.b = b;
    this.queued = time;
  }

  take(uid: number, skin: Remains, art: FuryArt) {
    const ev = this.a.uid === uid ? this.a : this.b.uid === uid ? this.b : null;
    if (!ev || !skin.player) return null;
    if (ev.side === 1 ? this.east : this.west) return null;
    const flyer = new Flyer(
      art,
      this.view,
      ev,
      skin,
      skin.player,
      this.a.actor === this.b.actor && ev.side === -1,
    );
    if (ev.side === -1) this.west = flyer;
    else this.east = flyer;
    return flyer;
  }

  private contact(art: FuryArt, y: number, age: number) {
    const t = ease.linear((age - MEET) / 0.24);
    if (!this.star) {
      this.strike = y;
      this.star = pictureOf(art.common('carnage/splat'), 106);
      this.view.addChildAt(this.star, 0);
    }
    if (!this.star.visible) return;
    this.star.rotation = t * 0.97;
    this.star.setSize(59 + 122 * ease.outCubic(t), 94 + 41 * t);
    this.star.y = y;
    this.star.alpha = 1 - ease.inQuad(t);
    this.star.visible = t < 1;
  }

  private exchange(a: BorrowedFace, b: BorrowedFace, age: number) {
    if (age < LOSE_HEAD || this.heads === 'swapped') return;
    if (this.heads === 'worn') {
      this.heads = 'loose';
      // The squirt leads the collision, the two flying heads cross in front of it.
      this.view.parent?.addChild(this.view);
      a.detach(this.view);
      b.detach(this.view);
    }
    const t = ease.linear((age - LOSE_HEAD) / (REJOIN - LOSE_HEAD));
    a.fly(b, t, -1);
    b.fly(a, t, 1);
    if (t >= 1) this.heads = 'swapped';
  }

  step(art: FuryArt, layout: Layout, time: number) {
    this.strike = 0;
    const left = this.west,
      right = this.east;
    if (!left || !right) {
      if (time - this.queued <= 0.45) return false;
      (left ?? right)?.land(SPAN + WINGS);
      return true;
    }
    this.born ??= time;
    const age = time - this.born;
    const y = crest(layout);
    left.pose(age, layout.span, y);
    right.pose(age, layout.span, y);
    if (age >= MEET) this.contact(art, y - 11, age);
    this.exchange(left.face, right.face, age);
    // Hand off after the swap, including a frame that stepped past both.
    const west = left.land(age);
    const east = right.land(age);
    return west && east;
  }
}

/** A double kill keeps the acquired bodies through their shared trajectory. */
export class HeadOn {
  private readonly layer: Container;
  private readonly art: FuryArt;
  private readonly pairs: Pair[] = [];
  private first: Kill | null = null;
  private at = -1;

  constructor(layer: Container, art: FuryArt) {
    this.layer = layer;
    this.art = art;
  }

  book(time: number, dead: Kill) {
    if (
      dead.cause !== 'kick' ||
      (dead.kind !== 'grunt' && dead.kind !== 'runner')
    )
      return;
    if (this.at !== time) {
      this.at = time;
      this.first = dead;
      return;
    }
    if (!this.first || this.first.side === dead.side) return;
    const clash = new Pair(this.first, dead, time);
    this.layer.addChild(clash.view);
    this.pairs.push(clash);
    this.first = null;
  }

  take(uid: number, skin: Remains) {
    for (const pair of this.pairs) {
      const body = pair.take(uid, skin, this.art);
      if (body) return body;
    }
    return null;
  }

  /** One spray and a wet smack at the crossing, even on a frame that covers two collisions. */
  pose(time: number, layout: Layout) {
    let strike = 0;
    for (let i = this.pairs.length - 1; i >= 0; i--) {
      const pair = this.pairs[i];
      if (!pair) continue;
      const landed = pair.step(this.art, layout, time);
      strike ||= pair.strike;
      if (!landed) continue;
      pair.view.destroy({ children: true });
      this.pairs.splice(i, 1);
    }
    return strike;
  }

  clear() {
    for (const pair of this.pairs) pair.view.destroy({ children: true });
    this.pairs.length = 0;
    this.at = -1;
    this.first = null;
  }
}
