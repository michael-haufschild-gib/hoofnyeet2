import { Container, Graphics } from 'pixi.js';
import { boardLine } from './sign';
import type { Layout } from '../stage';

const WIDE = 178;
const CREAM = 0xfff3d6;
/** Seconds the post takes to swing upright. */
const DROP = 0.22;
const SWING = 1.55;

/**
 * The board a world plants by the road once its boss is paste: its name and
 * what has become of its population. It is left behind when the pony goes.
 */
export class Milepost {
  readonly view = new Container();
  private readonly name = boardLine(19, CREAM, -129);
  private readonly was = boardLine(16, CREAM, -103);
  private readonly now = boardLine(22, 0xffe066, -103);
  private readonly strike = new Graphics();
  private at = 0;
  /** Seconds since the board went up, or less than nought while it is down. */
  private age = -1;

  constructor() {
    const board = new Graphics()
      .rect(-4, -90, 8, 96)
      .fill(0x3a2a22)
      .roundRect(-WIDE / 2, -168, WIDE, 86, 9)
      .fill(0x24714a)
      .roundRect(-WIDE / 2, -168, WIDE, 86, 9)
      .stroke({ color: 0x1c0a14, width: 4 })
      .roundRect(-WIDE / 2 + 6, -162, WIDE - 12, 74, 6)
      .stroke({ color: CREAM, width: 2 });
    const head = boardLine(12, CREAM, -151);
    head.text = 'NOW LEAVING';
    this.view.addChild(board, head, this.name, this.was, this.strike, this.now);
    this.view.visible = false;
  }

  /** True while the board is standing somewhere along the track. */
  get up() {
    return this.age >= 0;
  }

  /** Plants the board at a track position, for a world that held `was`. */
  raise(name: string, was: number, at: number) {
    this.at = at;
    this.age = 0;
    this.name.text = name.toUpperCase();
    this.name.scale.set(1);
    this.name.scale.set(Math.min(1, (WIDE - 26) / this.name.width));
    this.was.text = 'POPULATION ' + was;
    this.was.x = -12;
    const right = this.was.x + this.was.width / 2;
    const digits = String(was).length * 10 + 4;
    this.strike
      .clear()
      .moveTo(right - digits, -98)
      .lineTo(right + 2, -108)
      .stroke({ color: 0xff5a4a, width: 3 });
    this.now.text = '0';
    this.now.x = right + 16;
    this.view.visible = true;
  }

  /** Takes the board down. */
  clear() {
    this.age = -1;
    this.view.visible = false;
  }

  /** The board and the speed trap share a counterweight. Return how far the sign has risen. */
  update(dt: number, scroll: number, layout: Layout) {
    if (this.age < 0) return 0;
    this.age += dt;
    const fall = 1 - Math.min(1, this.age / DROP);
    const landed = Math.max(0, this.age - DROP);
    const wobble = Math.exp(-landed * 8) * Math.sin(landed * 28) * 0.07;
    const edge = (layout.board.right - layout.cx) / layout.zoom;
    this.view.x = Math.min(this.at, edge - WIDE / 2 - 5) - scroll;
    this.view.rotation = fall * fall * SWING + wobble;
    return 1 - this.view.rotation / SWING;
  }
}
