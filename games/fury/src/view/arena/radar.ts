import { Container, Graphics, Sprite } from 'pixi.js';
import type { FuryArt } from '../art';

/** Where the camera stands, in world units from the pony. */
const POST = 182;
/** How high its eye sits above the track. */
const TALL = 196;
/** World width of the camera itself. */
const WIDE = 54;
/** Seconds between one ticket and the next. */
const COOL = 6;
/** What the camera adds once it has read out a speed. */
const VERDICTS = [
  'IN A 30 ZONE',
  'TICKET ISSUED',
  'LICENCE REVOKED',
  'SMILE!',
  'POINTS ON YOUR HOOF',
  'SCHOOL ZONE',
] as const;

/**
 * A speed camera behind the track. It clocks the bodies the pony drives down
 * the line and writes tickets nobody will ever pay.
 */
export class Radar {
  readonly view = new Container();
  /** Called with a ticket's two lines and where to hang them, in world units. */
  onTicket: (speed: string, verdict: string, x: number, y: number) => void =
    () => {};
  readonly head = new Sprite();
  private readonly pole;
  private hit = 0;
  private readonly roll: () => number;
  private readonly size: number;
  private cool = 3;
  private record = 0;
  private aim = 1;
  private click = 0;

  constructor(art: FuryArt, roll: () => number) {
    this.roll = roll;
    const texture = art.common('carnage/camera');
    this.size = WIDE / Math.max(1, texture.width);
    this.head.texture = texture;
    this.head.anchor.set(0.5, 0.62);
    this.head.y = -TALL;
    this.pole = new Graphics()
      .rect(-3, -TALL, 6, TALL)
      .fill(0x3a2a22)
      .rect(-9, -TALL - 3, 18, 6)
      .fill(0x1c0a14);
    this.view.addChild(this.pole, this.head);
  }

  /** A body has just been driven off down the track towards `side`. */
  clock(side: number, chain: number) {
    this.aim = side < 0 ? -1 : 1;
    if (this.cool > 0) return;
    this.cool = COOL + this.roll() * 5;
    this.click = 1;
    const speed = Math.round(240 + this.roll() * 190 + chain * 45);
    const best = speed > this.record && this.record > 0;
    this.record = Math.max(this.record, speed);
    const verdict = best
      ? 'NEW TRACK RECORD'
      : (VERDICTS[Math.floor(this.roll() * VERDICTS.length)] ?? 'SMILE!');
    this.onTicket(speed + ' KM/H', verdict, this.view.x, -TALL - 52);
  }

  /** Lets the camera follow the last body out and settle after a shot. */
  update(time: number, dt: number, scroll: number, lift = 0) {
    this.cool = Math.max(0, this.cool - dt);
    this.click = Math.max(0, this.click - dt * 3.5);
    this.view.x = POST - scroll;
    const want = this.aim * 0.2 + Math.sin(time * 0.7) * 0.05;
    this.head.rotation += (want - this.head.rotation) * Math.min(1, dt * 6);
    this.head.scale.set(
      this.size * (1 + Math.sin(this.click * Math.PI) * 0.16),
    );
    this.hit = Math.max(0, this.hit - dt);
    const drop = 74 * lift;
    this.pole.scale.y = 1 - drop / TALL;
    if (this.hit > 0) this.buckle();
    else this.head.position.set(0, -TALL + drop);
  }

  /** One bird can break the camera even if it has just clocked a bank. */
  pluck() {
    this.hit = 0.66;
    this.click = 1;
    this.buckle();
    this.onTicket('1,024 KM/H', 'POULTRY IN MOTION', this.view.x, -TALL - 52);
  }

  private buckle() {
    const k = 1 - this.hit / 0.66;
    const fly = 4 * k * (1 - k);
    this.head.position.set(34 * fly, -TALL - 57 * fly + Math.sin(k * 10) * 9);
    this.head.rotation = k * 2 * Math.PI;
    if (k > 0.5) this.head.rotation -= Math.PI * 2;
  }
}
