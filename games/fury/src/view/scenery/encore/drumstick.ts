import { Container, Sprite, type Point } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { costumePath } from '../../players/program';
import { midwayArc } from '../midway/mechanism';

const THIGH = Math.hypot(52, 25);
const SHIN = Math.hypot(20, 85);
const FEMUR_ANGLE = Math.atan2(25, -52);
const TOE_ANGLE = Math.atan2(85, -20);
const TURN = Math.PI * 2;

/** Two hinges from one bone drawing. The far pair land a shade higher up the ridge. */
export class Drumstick {
  readonly leg = new Container({ label: 'pig shin' });
  private readonly top;
  private readonly heel;
  private readonly order;
  private readonly hip;
  private readonly size;
  private readonly ground;
  private readonly offset;

  constructor(layer: Container, art: FuryArt, i: number) {
    const path = costumePath('lastbell');
    const high = art.frame(path, 478, 0, 98, 59);
    const low = art.frame(path, 436, 41, 104, 103);
    this.top = new Sprite(high);
    this.top.label = 'femur';
    this.top.anchor.set(69 / 98, 21 / 59);
    this.heel = new Sprite(low);
    this.heel.label = 'foot';
    this.heel.anchor.set(59 / 104, 5 / 103);
    this.leg.addChild(this.top, this.heel);
    layer.addChild(this.leg);
    this.order = i;
    this.hip = (i % 2 ? 51 : -2) + (i < 2 ? -6 : 7);
    this.offset = (i % 2 ? 2.7 : 0) + (i < 2 ? Math.PI : 0);
    this.ground = i < 2 ? 91 : 99;
    this.size = i < 2 ? 0.7 : 0.76;
    if (i < 2) this.leg.tint = 0xb28683;
  }

  /** Solve the knee at the requested stride, reaching straight if the socket bounces out of range. @hot */
  private plant(step: number, y: number, lift: number) {
    const swing = Math.max(0, Math.sin(step));
    const x = (-36 + 22 * Math.cos(step) - 24 * lift * swing) / this.size;
    const high = this.ground - swing * (22 + 12 * lift);
    const height = (high - y) / this.size;
    const reach = Math.max(1, Math.hypot(x, height));
    const c =
      (reach * reach + THIGH * THIGH - SHIN * SHIN) / (2 * reach * THIGH);
    const pitch =
      Math.atan2(height, x) + Math.acos(Math.max(-1, Math.min(c, 1)));
    const kneeX = THIGH * Math.cos(pitch);
    const kneeY = THIGH * Math.sin(pitch);
    this.top.rotation = pitch - FEMUR_ANGLE;
    this.heel.position.set(kneeX, kneeY);
    this.heel.rotation = Math.atan2(height - kneeY, x - kneeX) - TOE_ANGLE;
  }

  /** Before it joins the socket, every leg falls under its own arc. @hot */
  gallop(
    target: Point,
    angle: number,
    mouth: Container,
    age: number,
    phase: number,
    lift: number,
    high: number,
  ) {
    const i = this.order;
    const blast = age - i * 0.047;
    this.leg.visible = blast >= 0;
    if (blast < 0) return;
    const k = ease.linear(blast / 0.82);
    const y = i % 2 ? -11 : -5;
    const side = i % 2 ? 1 : -1;
    const arc = midwayArc(k, 1);
    const dx = this.hip * Math.cos(angle) - y * Math.sin(angle);
    const dy = this.hip * Math.sin(angle) + y * Math.cos(angle);
    const end = target.y + dy;
    this.plant(phase + this.offset, end, lift);
    this.leg.position.set(
      mouth.x + (target.x + dx - mouth.x) * k + side * 18 * arc,
      mouth.y + (end - mouth.y) * k - arc * (high - i * 6),
    );
    this.leg.rotation = side * (1 - k) * TURN;
    this.leg.scale.set(0.13 + (this.size - 0.13) * k);
  }
}
