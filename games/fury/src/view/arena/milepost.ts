import { Container, Graphics, Text } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { boardLine } from './sign';
import type { Layout } from '../stage';

const WIDE = 178;
/** From the original hinge to the outer edge of the enamel. */
const HEIGHT = 170;
/** Two units of ink plus the sideways bounce of a fully extended post. */
const MARGIN = 17;
const CREAM = 0xfff3d6;
/** Seconds the post takes to swing upright. */
const DROP = 0.22;
const SWING = 1.55;
type Road = 'stand' | 'duck';

/**
 * The board a world plants by the road once its boss is paste: its name and
 * what has become of its population. It is left behind when the pony goes.
 */
export class Milepost {
  readonly view = new Container();
  private readonly pole = new Graphics().rect(-4, -1, 8, 1).fill(0x3a2a22);
  private readonly name = boardLine(19, CREAM, -129);
  private readonly was = boardLine(16, CREAM, -103);
  private readonly now = boardLine(22, 0xffe066, -103);
  private readonly strike = new Graphics();
  private at = 0;
  private road: Road = 'stand';
  /** Seconds since the board went up, or less than nought while it is down. */
  private age = -1;

  constructor() {
    const board = new Graphics()
      .roundRect(-WIDE / 2, -168, WIDE, 86, 9)
      .fill(0x24714a)
      .roundRect(-WIDE / 2, -168, WIDE, 86, 9)
      .stroke({ color: 0x1c0a14, width: 4 })
      .roundRect(-WIDE / 2 + 6, -162, WIDE - 12, 74, 6)
      .stroke({ color: CREAM, width: 2 });
    const head = boardLine(12, CREAM, -151);
    head.text = 'NOW LEAVING';
    this.view.addChild(
      this.pole,
      board,
      head,
      this.name,
      this.was,
      this.strike,
      this.now,
    );
    this.view.visible = false;
  }

  /** True while the board is standing somewhere along the track. */
  get up() {
    return this.age >= 0;
  }

  /** Plants the board at a track position, for a world that held `was`. */
  raise(name: string, was: number, at: number, road: Road = 'stand') {
    this.at = at;
    this.road = road;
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
    if (!this.up) return;
    this.age = -1;
    this.view.visible = false;
    for (const line of this.view.children)
      if (line instanceof Text) line.unload();
  }

  /** The board and the speed trap share a counterweight. Return how far the sign has risen. */
  update(dt: number, scroll: number, layout: Layout) {
    if (this.age < 0) return 0;
    this.age += dt;
    const fall = 1 - Math.min(1, this.age / DROP);
    const landed = Math.max(0, this.age - DROP);
    const wobble = Math.exp(-landed * 8) * Math.sin(landed * 28) * 0.07;
    const { board, sky, zoom, ui } = layout;
    // Match the safety board across the ring. On short wings, tuck the
    // rim under the last score row so the zero clears the Admiral's lid.
    const top = board.split
      ? Math.max(sky.bottom, board.statusY) + Math.max(4 * ui, 5 * zoom)
      : sky.signTop;
    const height = Math.min(290, (layout.ground - top) / zoom);
    const duck = this.road === 'duck' ? ease.smoothstep(scroll / WIDE) : 0;
    const rise = Math.max(0, height - HEIGHT) * (1 - duck);
    this.view.pivot.y = rise;
    this.pole.y = 6 + rise;
    this.pole.scale.y = 96 + rise;
    // Inset short screens have no room beyond the lid. Plant the zero
    // in the gap between the Admiral and his throne instead.
    const edge = (board.right - layout.cx) / zoom - WIDE / 2 - MARGIN;
    const wing = board.short && edge < 280 ? Math.min(160, edge) : edge;
    this.view.x = Math.min(this.at, wing) - scroll;
    this.view.rotation = fall * fall * SWING + wobble;
    return 1 - this.view.rotation / SWING;
  }
}
