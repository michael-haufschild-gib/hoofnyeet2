import { Container, Graphics, Text } from 'pixi.js';
import type { PadBox } from '../../controls';
import { DISPLAY_FONT, rasterLabel } from '../popups';

const INK = 0x210e21;

/** Condensed lettering with a hard ink trap that survives a shower of blood. */
export function inkLabel(word: string, size: number) {
  const text = new Text({
    text: word,
    style: {
      fontFamily: DISPLAY_FONT,
      fontSize: size,
      fill: 0xffffff,
      stroke: { color: INK, width: size * 0.145, join: 'round' },
      padding: 4,
    },
  });
  text.anchor.set(0.5);
  return text;
}

/** Fit the word by its real glyphs so the rounded ends of a key stay clear. */
export function fitWord(
  text: Text,
  x: number,
  y: number,
  w: number,
  h: number,
  density: number,
  stretch = 1,
) {
  text.position.set(x, y);
  const width = Math.max(text.bounds.width, 1);
  const height = Math.max(text.bounds.height, 1);
  text.scale.set(Math.min(w / width, h / height));
  rasterLabel(text, text.scale.x * stretch, density);
}

/** A sprung arcade key. Its face travels down into its rim on a press. */
export class Keycap {
  readonly view = new Container();
  readonly top = new Container();
  private readonly base = new Graphics();
  private readonly face = new Graphics();
  private last: PadBox | null = null;
  private tone = 0;
  private pressure = 0;
  private depth = 0;
  private height = 0;
  private corner = 0;

  constructor() {
    this.view.addChild(this.base, this.top);
    this.top.addChild(this.face);
  }

  /** A new press bottoms the spring at once. */
  press() {
    this.pressure = 1;
  }

  /** Redraw only for a new outline or new material. All motion is on the assembled face. */
  lay(box: PadBox, tone: number, dt: number) {
    const changed = this.last !== box || this.tone !== tone;
    if (changed) {
      this.last = box;
      this.tone = tone;
      this.shape(box, tone);
    }
    this.top.y = this.depth * this.pressure;
    this.pressure = Math.max(0, this.pressure - dt * 9);
    return changed;
  }

  /** Where the word and timing rings sit, above the bevel. */
  get faceHeight() {
    return this.height;
  }

  /** Radius of the face's rounded edge. */
  get radius() {
    return this.corner;
  }

  private shape(box: PadBox, tone: number) {
    const { x, y, w, h, ui } = box;
    this.view.position.set(x, y);
    this.depth = Math.min(8 * ui, h * 0.09);
    this.height = h - this.depth;
    const H = this.height;
    const r = Math.min(21 * ui, H * 0.31);
    this.corner = r;
    const edge = Math.min(ui * 3, r * 0.22);
    this.base
      .clear()
      .roundRect(0, this.depth, w, H, r)
      .fill(tone)
      .roundRect(0, this.depth, w, H, r)
      .fill({ color: INK, alpha: 0.56 })
      .stroke({ color: INK, width: edge * 1.45 });
    this.face
      .clear()
      .roundRect(0, 0, w, H, r)
      .fill(tone)
      .stroke({ color: INK, width: edge * 1.35 })
      .roundRect(edge, edge, w - edge * 2, H - edge * 2, r - edge)
      .stroke({ color: 0xfff6e4, alpha: 0.39, width: edge * 0.77 })
      .roundRect(edge * 2, edge * 2, w - edge * 4, H * 0.36, r * 0.62)
      .fill({ color: 0xffffff, alpha: 0.13 })
      .roundRect(r * 0.86, edge * 1.85, w * 0.14, edge, edge / 2)
      .fill({ color: 0xffffff, alpha: 0.52 });
  }
}
