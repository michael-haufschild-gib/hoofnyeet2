import { Container, Point } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import type { Windmill } from '../scenery/windmill';
import type { Layout } from '../stage';
import { Livestock } from './stock';

const ORIGIN = new Point();
const EDGE = new Point(0, 100);
const TURN = Math.PI * 2;
const FOLD = 0.206;

/** A hooked spoke takes the place of one paid line drive. No second trip through the collision code. */
export class Harrow {
  readonly view = new Container({ label: 'runaway mill', visible: false });
  private readonly herd;
  private readonly centre = new Point();
  private readonly rim = new Point();
  private readonly mill;
  private readonly close = new Point();
  private readonly end = new Point();
  private at = 0;
  private turn = 0;
  private goal = 0;
  private slant: Side = 1;
  private free: number | null = null;
  private tip: Container | null = null;
  private scale = 1;
  private driving = false;

  constructor(art: FuryArt, mill: Windmill) {
    this.mill = mill;
    this.herd = new Livestock(art);
    this.view.addChild(this.herd.view);
  }

  get released() {
    return this.free !== null;
  }

  /** Crossing hands turns the screw back. Simultaneous hits still kick the rim. */
  turnBy(time: number, side: Side, x: number) {
    if (this.released) return false;
    const mill = this.mill;
    this.view.visible = true;
    this.turn = mill.rotor.rotation;
    if (!mill.driven) this.goal = this.turn;
    mill.driven = true;
    this.goal += (side * TURN) / 4;
    this.at = time;
    this.slant = side;
    return this.herd.snag(time, x);
  }

  /** A kick that empties wave one sends the same wheel on its way without a borrowed pin. */
  detach(time: number, side: Side, tip: Container | null) {
    const mill = this.mill;
    if (this.released) return;
    this.free = time;
    this.tip = tip;
    this.driving = tip !== null;
    this.slant = side;
    this.turn = mill.rotor.rotation;
    this.view.visible = true;
    this.herd.view.visible = mill.driven;
    mill.driven = true;
    this.view.addChildAt(mill.rotor, 0);
  }

  private locate() {
    this.view.toLocal(ORIGIN, this.mill.axle, this.centre);
    this.view.toLocal(EDGE, this.mill.axle, this.rim);
    this.scale = (this.rim.y - this.centre.y) / 100;
  }

  private hooked(time: number, span: number) {
    const t = time - this.at;
    const k = ease.outCubic(t / 0.29);
    const buckle = 0.34 * Math.sin(t * 24) * (1 - ease.outQuad(t / 0.52));
    const a = this.turn + (this.goal - this.turn) * k + this.slant * buckle;
    this.mill.rotor.rotation = a;
    this.herd.frame(
      time,
      span,
      this.centre.x,
      this.centre.y,
      Math.max(45, 91 * this.scale),
      a,
      false,
    );
  }

  private lead(age: number, span: number) {
    const side = this.slant;
    const tip = this.tip;
    if (tip?.parent?.visible && age < FOLD) {
      this.view.toLocal(ORIGIN, tip, this.end);
      this.end.x -= side * 43;
    } else if (!tip || !this.end.x) {
      this.end.set(side * Math.min(span * 0.59, 145), -101);
    }
    const k = ease.outQuad(age / (this.driving ? 0.108 : FOLD));
    const x = this.centre.x + (this.end.x - this.centre.x) * k;
    const y = this.centre.y + (this.end.y - this.centre.y) * k;
    this.close.set(x, y - 41 * Math.sin(Math.PI * k));
  }

  private roll(age: number, span: number) {
    const t = age - FOLD;
    const k = ease.smoothstep(t / 0.26);
    const limit = span - 66;
    const from = this.slant * this.end.x;
    const away = (0.96 * t) / 1.08;
    const pos = from + (limit - from) * k - (limit * 2 + 266) * away * away;
    const leap = 64 * Math.sin(Math.PI * k);
    this.close.set(this.slant * pos, (1 - k) * this.end.y - 111 * k - leap);
  }

  private loose(time: number, age: number, span: number) {
    this.view.visible = age < 1.56;
    if (!this.view.visible) return;
    const rotor = this.mill.rotor;
    if (age < FOLD) this.lead(age, span);
    else {
      if (!this.end.x) this.lead(FOLD, span);
      this.roll(age, span);
    }
    const k = ease.outCubic(age / 0.16);
    const a = this.turn - this.slant * age * 15.3;
    const scale = this.scale + (0.76 - this.scale) * k;
    const thump = 1 - ease.outQuad((1 - Math.cos(a)) * 3);
    rotor.position.set(this.close.x, this.close.y + thump * 4);
    rotor.scale.set(scale * (1 + 0.13 * thump), scale * (1 - 0.11 * thump));
    rotor.rotation = a;
    this.herd.frame(time, span, rotor.x, rotor.y, 83 * scale, a, true);
  }

  frame(time: number, layout: Layout) {
    if (!this.view.visible) return;
    this.locate();
    if (this.free === null) this.hooked(time, layout.span);
    else this.loose(time, time - this.free, layout.span);
  }
}
