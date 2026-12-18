import { Container, Graphics } from 'pixi.js';
import type { Layout } from '../stage';
import { fitWord, inkLabel } from './keycap';

const INK = 0x210d25;
type Instrument = 'rage' | 'weapon' | 'boss';

function fuse(frame: Graphics, w: number) {
  frame
    .moveTo(7, -12.5)
    .lineTo(w - 15, -12.5)
    .lineTo(w, -12)
    .lineTo(w - 6, -5)
    .lineTo(w, -4)
    .lineTo(w - 7, 4)
    .lineTo(w - 2, 4)
    .lineTo(w - 10, 12.5)
    .lineTo(7, 12.5)
    .quadraticCurveTo(-2, 12.5, -2, 0)
    .quadraticCurveTo(-2, -12.5, 7, -12.5)
    .closePath()
    .fill(0x44102e)
    .stroke({ color: INK, width: 2.4, join: 'round' })
    .poly([6, 8, w - 9, 8, w - 12, 11, 6, 11])
    .fill(0x9d284d)
    .poly([5, -10, w - 25, -10, w - 27, -8, 4, -8])
    .fill(0xac3460);
}

function cartridge(frame: Graphics, w: number) {
  frame
    .roundRect(-1.5, -13, w + 3, 26, 5)
    .fill(INK)
    .roundRect(1, -10, w - 2, 20, 3)
    .fill(0x432338);
  for (let x = w - 14; x > 9; x -= 11) {
    frame.poly([x, -10, x + 6, -10, x - 2, 10, x - 8, 10]);
  }
  frame.fill(0x5a3344);
}

function armour(frame: Graphics, w: number) {
  frame
    .roundRect(-1.5, -12.5, w + 3, 25, 9)
    .fill(INK)
    .roundRect(1, -10, w - 2, 20, 6)
    .fill(0x471b35)
    .roundRect(1, -8, w - 2, 18, 6)
    .fill(0x68334b);
}

/** The scale, glass and lettering stay put while the charge drains below them. */
export class Gauge extends Container {
  readonly title = inkLabel('', 36);
  private readonly frame = new Graphics();
  private readonly column = new Graphics();
  private readonly glass = new Graphics();
  private readonly kind: Instrument;
  private widthInUnits = 0;
  private layout: Layout | null = null;
  private word = '';

  constructor(kind: Instrument) {
    super();
    this.kind = kind;
    this.addChild(this.frame, this.column, this.glass, this.title);
    this.column.x = 1;
  }

  /** Leave the name readable across either side of the moving boundary. */
  show(
    layout: Layout,
    left: number,
    y: number,
    span: number,
    fill: number,
    color: number,
  ) {
    this.position.set(left, y);
    const { ui, board } = layout;
    const w = Math.max(20, span / ui);
    const resize = this.widthInUnits !== w || this.layout !== layout;
    if (resize || this.word !== this.title.text) {
      this.layout = layout;
      this.widthInUnits = w;
      this.word = this.title.text;
      this.scale.set(ui);
      this.refit(w, board.density, ui, resize);
    }
    this.column.tint = color;
    this.column.scale.x = Math.max(0, Math.min(1, fill));
  }

  private refit(w: number, density: number, ui: number, resize: boolean) {
    const rage = this.kind === 'rage';
    const bolt = rage && (w > 104 || this.word.length < 6);
    if (resize || rage) this.shape(w, bolt);
    const margin = bolt ? 16 : rage ? 8 : 0;
    const room = Math.max(12, w - margin);
    const { width, height } = this.title.bounds;
    const natural = (22.5 * width) / Math.max(1, height);
    const squeeze = Math.min(1.32, Math.max(1, natural / (room - 8)));
    fitWord(
      this.title,
      room / 2,
      -0.6,
      (room - 8) * squeeze,
      22.5,
      density,
      ui,
    );
    this.title.scale.x /= squeeze;
  }

  private shape(w: number, bolt: boolean) {
    this.frame.clear();
    if (this.kind === 'rage') fuse(this.frame, w);
    else if (this.kind === 'weapon') cartridge(this.frame, w);
    else armour(this.frame, w);
    this.glass.clear();
    if (bolt) this.flames(w);
    const edge = w - (this.kind === 'rage' ? 12 : 2);
    this.column
      .clear()
      .moveTo(0, -5)
      .quadraticCurveTo(0, -10, 5, -10)
      .lineTo(edge - 4, -10)
      .quadraticCurveTo(edge, -10, edge, -6)
      .lineTo(edge - 4, 7)
      .quadraticCurveTo(edge - 5, 10, edge - 9, 10)
      .lineTo(5, 10)
      .quadraticCurveTo(0, 10, 0, 5)
      .closePath()
      .fill(0xffffff)
      .poly([1, 4, edge - 4, 4, edge - 6, 9, 4, 9])
      .fill(0xc48095);
    this.glass
      .roundRect(4, -9.5, edge - 6, 2.3, 1.15)
      .fill({ color: 0xffebc2, alpha: 0.33 })
      .roundRect(5, -9.5, 6, 2.3, 1.15)
      .fill({ color: 0xfff6ca, alpha: 0.62 });
  }

  private flames(w: number) {
    this.glass
      .poly([
        w - 18,
        -3,
        w - 5,
        -10,
        w - 12,
        -1,
        w - 5,
        -2,
        w - 16,
        9,
        w - 14,
        1,
        w - 20,
        2,
      ])
      .fill(0xff4673)
      .stroke({ color: INK, width: 1.7, join: 'round' })
      .poly([w - 16, -2, w - 10, -6, w - 15, 0, w - 11, -0.3, w - 15, 5])
      .fill(0xffde57);
  }
}
