import { Container, Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Side } from '../../sim/types/types';
import type { Layout } from '../stage';
import type { Theatre, Victim } from './weapon';

interface Exhibit {
  view: Container;
  from: number;
  x: number;
  y: number;
  sx: number;
  sy: number;
  turn: number;
}

interface Return {
  tent: Container;
  victim: Victim;
}

function flight(part: Exhibit, age: number, x: number, y: number, side: Side) {
  const k = Math.max(0, Math.min(1, (age - part.from) / 0.65));
  const v = part.view;
  v.visible = k < 1;
  if (!v.visible) return;
  const tuck = ease.smoothstep(k);
  const spin = side * (k * k * 6.3);
  const c = Math.cos(spin),
    s = Math.sin(spin);
  const dx = part.x - x,
    dy = part.y - y;
  const radius = (1 - tuck) / (1 + 2.8 * k);
  v.position.set(
    x + (dx * c - dy * s) * radius,
    y + (dy * c + dx * s) * radius,
  );
  v.rotation = part.turn + spin;
  const swell = 1 + 0.58 * Math.sin(Math.PI * tuck);
  const shrink = 1 - ease.inQuad((k - 0.62) / 0.38);
  v.scale.set(part.sx * shrink * swell, part.sy * shrink * (swell + tuck));
}

function returnTicket(
  pair: Return,
  t: number,
  index: number,
  layout: Layout,
  x: number,
  y: number,
  side: Side,
) {
  const { victim, tent } = pair;
  const body = victim.sprite;
  body.visible = t >= 0 && t < 1;
  tent.visible = t > 0.05 && t < 1;
  if (!body.visible) return;
  const k = ease.outQuad(t / 0.238);
  const lead = Math.min(1, (1.5 - 0.5 * t) * t);
  const target = -(layout.span + 135) * side;
  const kick = 1 - ease.outQuad(Math.abs(t - 0.255) / 0.108);
  const arc = 4 * lead * (1 - lead);
  const { board, ground, zoom } = layout;
  const ceiling = (board.bottom - ground) / zoom + 34;
  const lift = Math.min(95, Math.max(0, y - ceiling - 10));
  const tier = index % 2 === 0 ? 0.64 : 1;
  const atX = x + (target - x) * lead;
  const atY = y + 56 * lead - arc * lift * tier;
  const stretch = 0.78 * k;
  victim.player?.flail(index + t * 2.1);
  body.position.set(atX, atY);
  body.rotation = side * (index * 0.6 + t * 10.4);
  body.scale.set(
    victim.sx * stretch * (1 + 0.42 * kick),
    victim.sy * stretch * (1 - 0.38 * kick),
  );
  if (!tent.visible) return;
  tent.alpha = 1;
  const latch = ease.outQuad((t - 0.05) / 0.205);
  const flip = 1 - latch;
  const pin = 12 * stretch;
  const arcY =
    atY + 15 + (y - atY) * flip - Math.min(55, lift) * flip * latch * 4;
  tent.position.set(
    atX + (x - atX) * flip,
    Math.max(ceiling + 12, arcY - pin * Math.sin(body.rotation)),
  );
  tent.scale.set(latch * (1.51 + 0.66 * kick));
  tent.rotation = side * (Math.PI * 2 * flip + 0.25 * Math.sin(8 * t + index));
}

/** Evidence rides back on the same bodies, each number used at most once. */
export class Inquest {
  readonly view = new Container({ label: 'lost property' });
  private readonly debris: Exhibit[] = [];
  private readonly tags: Container[] = [];
  private readonly docket: Return[] = [];
  private lifted = false;
  private teeth = 0;

  constructor(on: Theatre) {
    for (const tent of on.arena.evidence.gather(on.arena.scroll)) {
      this.take(tent, 0.04 * this.tags.length);
      this.tags.push(tent);
    }
  }

  /** The helmets come loose on the cast update following the killing blow. */
  collect(on: Theatre, age: number) {
    if (this.lifted) return;
    this.lifted = true;
    for (const helmet of on.cast.tins.falling()) this.take(helmet, age);
    for (const tooth of on.gore.liftTeeth()) {
      this.take(tooth, age + this.teeth * 0.017);
      this.teeth++;
    }
  }

  private take(piece: Container, from: number) {
    piece.zIndex = 0;
    this.view.addChild(piece);
    this.debris.push({
      view: piece,
      from,
      x: piece.x,
      y: piece.y,
      sx: piece.scale.x,
      sy: piece.scale.y,
      turn: piece.rotation,
    });
  }

  /** A clean lane starts with a baby tooth torn loose from the first mouth. */
  pry(on: Theatre, victim: Victim, k: number, age: number) {
    if (this.teeth || k < 0.23 || age > 0.62) return;
    this.teeth++;
    const tooth = new Sprite(on.art.common('carnage/tooth'));
    tooth.anchor.set(0.5);
    tooth.scale.set(29 / Math.max(1, tooth.texture.height));
    const body = victim.sprite;
    tooth.position.set(
      body.x - 0.18 * victim.w * Math.sign(victim.x),
      body.y - 0.13 * victim.h,
    );
    tooth.rotation = body.rotation;
    this.take(tooth, age);
  }

  /** The weapon owns this flailing puppet until its last flight or a new run. */
  file(victim: Victim) {
    const tent = this.tags[this.docket.length];
    if (!tent) return;
    const body = victim.sprite;
    body.zIndex = 0;
    body.visible = false;
    this.view.addChild(body, tent);
    this.docket.push({ tent, victim });
  }

  /** Delay each throw enough to see individual numbers land on the second pass. */
  frame(
    age: number,
    after: number,
    x: number,
    y: number,
    layout: Layout,
    side: Side,
  ) {
    if (after < 0) {
      for (const exhibit of this.debris) flight(exhibit, age, x, y, side);
      return false;
    }
    if (this.debris.length) {
      for (const exhibit of this.debris) exhibit.view.visible = false;
      this.debris.length = 0;
    }
    for (let i = 0; i < this.docket.length; i++) {
      const pair = this.docket[i];
      if (pair) returnTicket(pair, after - 0.104 * i, i, layout, x, y, side);
    }
    return (
      this.docket.length > 0 && after < 1 + 0.104 * (this.docket.length - 1)
    );
  }
}
