import { Container, Graphics, type PointData } from 'pixi.js';
import {
  ease,
  nextRandom,
  stream,
} from '../../../../../packages/core/src/index';
import type { DemolitionTarget } from '../../sim/types/demolition';
import type { Side } from '../../sim/types/types';
import { pictureOf } from '../gear/acts';
import type { ScrapCell } from './panels';

const GRAVITY = 1540;
const PAPER_REACH = 226;
const FLUTTER = 13;
// A sheet can turn corner first. Reserve room for the widest of the five cuts.
const CELL_RADIUS = 288 / Math.sqrt(2);
const CORNER = Math.ceil(66 / Math.sqrt(2));

/** Ballistic release, two progressively smaller floor collisions, then rolling friction. */
export class ScrapArc {
  at = -1;
  private x = 0;
  private y = 0;
  private vx = 0;
  private lift = 0;
  private spin = 0;
  private angle = 0;
  private floor = 0;
  private impact = 0;
  private bounce = 0;
  private flat = false;
  private readonly piece;

  constructor(piece: Container) {
    this.piece = piece;
  }

  launch(
    time: number,
    vx: number,
    lift: number,
    spin: number,
    radius: number,
    rest?: number,
  ) {
    const piece = this.piece;
    this.at = time;
    this.floor = -radius;
    this.x = piece.x;
    this.y = Math.min(this.floor, piece.y);
    this.vx = vx;
    this.lift = Math.min(
      lift,
      Math.sqrt(Math.max(0, 2 * GRAVITY * (262 + this.y - radius))),
    );
    this.spin = spin;
    this.angle = piece.rotation;
    const speed = Math.sqrt(
      this.lift * this.lift + 2 * GRAVITY * (this.floor - this.y),
    );
    this.impact = (this.lift + speed) / GRAVITY;
    this.bounce = speed * 0.38;
    this.flat = rest !== undefined;
    if (rest !== undefined && this.impact > 0) {
      // Finish the nearest half-turn at first contact, with a painted edge down.
      const turns = Math.round(
        (this.angle + spin * this.impact - rest) / Math.PI,
      );
      this.spin = (rest + turns * Math.PI - this.angle) / this.impact;
    }
  }

  /** Evaluate at absolute age so skipped frames and pauses cannot integrate extra gravity. */
  pose(time: number) {
    const t = time - this.at;
    const after = Math.max(0, t - this.impact);
    const first = Math.min(t, this.impact);
    const arc = (2 * this.bounce) / GRAVITY;
    const loose = Math.max(0, after - arc);
    const kick = loose > 0 ? this.bounce * 0.36 : this.bounce;
    const dt = loose > 0 ? loose : after;
    const rebound = Math.max(0, dt * (kick - GRAVITY * dt * 0.5));
    const travel = first + 0.21 * (1 - Math.exp(-4.7 * after));
    const x = this.x + this.vx * travel;
    const wall = 247 + this.floor;
    const fold = Math.max(0, Math.abs(x) - wall);
    this.piece.x = x - Math.sign(x) * fold * 1.49;
    this.piece.y =
      this.y + first * (GRAVITY * first * 0.5 - this.lift) - rebound;
    // A flat plate rocks on the rebound. Round parts reverse their roll at a rail.
    const roll =
      fold === 0 || this.vx === 0 ? travel : (this.piece.x - this.x) / this.vx;
    this.piece.rotation =
      this.angle + this.spin * (this.flat ? first + rebound * 0.0007 : roll);
  }
}

const CHIPS: Record<DemolitionTarget, number> = {
  trabant: 0x91d9fa,
  challenger: 0xf9f4df,
  orphanage: 0xe14036,
  box: 0xe79b49,
  binder: 0xe83332,
  moon: 0xabcbff,
  planet: 0xf6be30,
  cabinet: 0x9cd4fc,
};

function chip(color: number) {
  return new Graphics({ label: 'flying chip' })
    .poly([-7, -3, 2, -6, 8, 0, 1, 5, -5, 3])
    .fill(color)
    .stroke({ width: 2, color: 0x2d1b22, join: 'round' })
    .poly([-6, -3, 2, -5, 1, -2])
    .fill(0xfff6da);
}

class Fragment {
  readonly view;
  readonly arc;
  private readonly size;
  private readonly kind;
  private dx = 0;
  private lane = 0;
  private sway = 0;
  private x = 0;
  private y = 0;

  constructor(cell: ScrapCell, target: DemolitionTarget, index: number) {
    this.kind = target;
    const sheet = index % 3 === 0 ? 3 : index % 3 === 1 ? 4 : 5;
    if (target === 'binder') {
      this.view = pictureOf(cell(sheet), 38 + (index % 5) * 7);
      this.view.label = 'redacted sheet';
    } else if (target === 'cabinet') {
      this.view = pictureOf(cell(5), 17 + (index % 3) * 4);
      this.view.label = 'payout token';
    } else this.view = chip(CHIPS[target]);
    this.view.visible = false;
    this.size = this.view.scale.x;
    this.arc = new ScrapArc(this.view);
  }

  launch(
    t: number,
    x: number,
    y: number,
    dx: number,
    draw: number,
    lane: number,
  ) {
    this.dx = dx;
    this.lane = lane;
    this.x = x;
    this.y = this.kind === 'binder' ? -123 : y;
    this.view.position.set(x, this.y);
    this.view.rotation = draw * 2;
    this.sway = draw;
    const coin = this.kind === 'cabinet';
    const speed = (coin ? 354 : 204) + 176 * draw;
    this.arc.launch(
      t,
      dx,
      speed,
      Math.sign(dx) * (3 + draw * 12),
      coin ? 11 : 6,
    );
  }

  private page(age: number, extra: number) {
    const turn = this.sway * 6.28;
    const rise = 0.28 + this.sway * 0.22;
    const down = Math.max(0, age - rise);
    const arc = ease.outQuad(age / rise);
    const wind = Math.sin(down * 7 + turn);
    // Farther sheets tumble towards the audience on wide screens. Their
    // launch points stay on the spine, even through a mid-flight rotation.
    const fly = ease.outCubic(age / 0.8);
    const front = Math.min(1, extra / 520) * Math.abs(this.lane) * fly;
    const size = this.size * (1 + front);
    const corner = size * CELL_RADIUS;
    const reach = this.dx + this.lane * (extra - CORNER * front);
    this.view.x = this.x + reach * fly + FLUTTER * wind * arc;
    const peak = Math.min(76 + this.sway * 48, 166 - corner);
    this.view.y = Math.min(
      8 - corner,
      this.y -
        peak * arc +
        (143 - this.sway * 83) * down +
        Math.sin(11 * down) * 7 * arc,
    );
    this.view.rotation =
      0.67 * wind + Math.sign(this.dx) * 6.28 * ease.outCubic(age / 0.68);
    this.view.scale.set(size * Math.cos(6 * age + turn), size);
  }

  pose(time: number, extra: number) {
    if (this.arc.at < 0) return;
    const age = time - this.arc.at;
    const life = this.kind === 'binder' ? 2.15 : 1.22;
    this.view.visible = age >= 0 && age < life;
    if (!this.view.visible) return;
    this.view.alpha = ease.smoothstep((life - age) / 0.17);
    if (this.kind === 'binder') return this.page(age, extra);
    this.arc.pose(time);
    if (this.kind === 'cabinet')
      this.view.scale.x = this.size * Math.cos(13 * age + this.sway);
  }
}

/** Fixed pool per act. Paper shows the same redaction on the reverse. */
export class ScrapShower {
  readonly view = new Container({ label: 'spray' });
  private readonly pool: Fragment[] = [];
  private readonly paper: boolean;
  private cursor = 0;
  private readonly seed;

  constructor(cell: ScrapCell, target: DemolitionTarget, lap: number) {
    this.paper = target === 'binder';
    const coin = target === 'cabinet';
    this.seed = stream(lap, 'view:scrap:' + target);
    const count = this.paper ? 28 : coin ? 22 : 12;
    for (let i = 0; i < count; i++) {
      const bit = new Fragment(cell, target, i);
      this.pool.push(bit);
      this.view.addChild(bit.view);
    }
  }

  private amount(step: number, hard: boolean) {
    if (step === 4) return this.pool.length;
    if (step) return 5;
    return hard ? 2 : 1;
  }

  private blast(time: number, site: PointData, finish: boolean, i: number) {
    const part = this.pool[this.cursor++ % this.pool.length];
    if (!part) return;
    const draw = nextRandom(this.seed);
    const { x, y } = site;
    const from = finish ? (draw - 0.5) * 90 : x;
    const side: Side = x > 0 ? 1 : -1;
    const scatter = i % 2 ? 1 : -1;
    const out =
      (finish ? scatter : side) * (0.45 + 0.55 * nextRandom(this.seed));
    const delay = finish ? (i % 7) * 0.027 : 0;
    const range = finish ? 240 : 150;
    const bay = (Math.floor(i / 2) + nextRandom(this.seed)) / 14;
    const spray = finish
      ? scatter * (60 + bay * (PAPER_REACH - 60))
      : 210 * out;
    const speed = this.paper ? spray - from : range * out;
    part.launch(time + delay, from, y, speed, draw, finish ? scatter * bay : 0);
  }

  hit(time: number, site: PointData, step: number, hard: boolean) {
    if (this.paper && !step) return;
    const count = this.amount(step, hard);
    for (let i = 0; i < count; i++) this.blast(time, site, step === 4, i);
  }

  pose(time: number, halfWidth: number) {
    const extra = Math.max(0, halfWidth - PAPER_REACH - FLUTTER - CORNER);
    for (const bit of this.pool) bit.pose(time, extra);
  }
}
