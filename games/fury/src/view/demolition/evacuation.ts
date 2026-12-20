import { Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { pictureOf } from '../gear/acts';
import type { BreakingShell, ScrapCell } from './panels';

// Window centre, seat width, open approach to a safe landing.
const SEATS = [
  [-63, -165, 32, -218, -140],
  [0, -164, 31, -97, -164],
  [63, -165, 32, 151, -176],
  [-68, -107, 42, -155, -90],
  [0, -117, 31, 94, -125],
  [67, -107, 42, 220, -121],
  [-67, -42, 42, -32, -184],
  [67, -42, 42, 32, -150],
] as const;

class WindowSeat {
  readonly view = new Container({ label: 'window seat' });
  private readonly canopy;
  private readonly face;
  private readonly sill;
  private readonly seat;
  private readonly delay;
  private at = -1;

  constructor(
    cell: ScrapCell,
    seat: (typeof SEATS)[number],
    i: number,
    lap: number,
  ) {
    this.seat = seat;
    this.delay = i * 0.61 + lap;
    this.face = pictureOf(cell((i + lap) % 2 ? 4 : 3), seat[2]);
    this.face.label = 'toy resident';
    this.canopy = pictureOf(cell(5), 62);
    this.canopy.label = 'parachute';
    this.canopy.anchor.set(0.5, 0.96);
    this.sill = new Graphics({ label: 'spring seat' })
      .roundRect(-0.54 * seat[2], 0, 1.08 * seat[2], 7, 2)
      .fill(0xe5a750)
      .stroke({ width: 2, color: 0x572618 })
      .rect(-0.45 * seat[2], 1, 0.9 * seat[2], 2)
      .fill(0xffefad);
    this.view.addChild(this.canopy, this.face, this.sill);
  }

  release(time: number) {
    this.at = time;
  }

  pose(time: number, body: BreakingShell) {
    const [x, y, size, endX, endY] = this.seat;
    const age = time - this.at;
    const aloft = this.at >= 0 && age >= 0;
    const sway = Math.sin(3.9 * time + this.delay);
    this.canopy.visible = aloft && age >= 0.045;
    this.sill.y = 0.36 * size;
    if (!aloft) {
      this.view.position.set(x + body.view.x, y + body.view.y + 2.3 * sway);
      this.view.rotation = body.view.rotation;
      this.face.rotation = 0.13 * sway + 0.39 * body.jolt;
      this.face.y = -5.5 * Math.abs(body.jolt);
      return;
    }
    const spread = ease.outCubic(age / 0.61);
    const lift = ease.outQuad(age / 0.34);
    const apex = Math.max(-208, Math.min(y - 40, endY - 24));
    const glide = ease.smoothstep((age - 0.34) / 0.9);
    this.view.x = x + (endX - x) * spread + 9 * sway * spread;
    this.view.y = y + (apex - y) * lift + (endY - apex + 8 * sway) * glide;
    this.view.rotation = 0.23 * Math.cos(4.2 * time + this.delay);
    this.face.rotation = -0.06 * sway;
    this.face.y = -2.5 * Math.cos(7 * age);
    this.canopy.y = -size * 0.36;
    this.canopy.rotation = -this.view.rotation * 1.65;
    this.canopy.scale.x =
      this.canopy.scale.y * ease.outCubic((age - 0.045) / 0.17);
  }
}

/** The roof row, gallery and ground floor all leave before the foundation gives. */
export class ToyRescue {
  readonly view = new Container({ label: 'evacuation' });
  private readonly seats;

  constructor(cell: ScrapCell, lap: number) {
    this.seats = SEATS.map((seat, i) => new WindowSeat(cell, seat, i, lap));
    for (const seat of this.seats) this.view.addChild(seat.view);
  }

  release(step: number, time: number) {
    const row = (step - 1) * 3;
    for (let i = 0; i < 3; i++) this.seats[row + i]?.release(time + i * 0.025);
  }

  pose(time: number, body: BreakingShell) {
    for (const seat of this.seats) seat.pose(time, body);
  }
}
