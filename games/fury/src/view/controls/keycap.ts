import { BitmapText, Container, Graphics, Text } from 'pixi.js';
import type { PadBox } from '../../controls';
import type { Side } from '../../sim/types/types';
import { bootKey } from './shoe';
import { DISPLAY_FONT } from '../popups';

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

/**
 * Round up to the nearest quarter at the largest displayed size, keeping
 * thin strokes even on small type. A tier change then needs no repaint.
 */
function rasterLabel(text: Text | BitmapText, peak: number, density: number) {
  if (text instanceof BitmapText) return;
  const fitted = Math.ceil(peak * density * 4) / 4;
  const resolution = Math.min(density, Math.max(0.75, fitted));
  if (text.resolution !== resolution) text.resolution = resolution;
}

/** Fit the word by its real glyphs so the rounded ends of a key stay clear. */
export function fitWord(
  text: Text | BitmapText,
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
  private struck = false;
  private depth = 0;
  private height = 0;
  private readonly side: Side | 0;

  constructor(side: Side | 0 = 0) {
    this.side = side;
    this.view.addChild(this.base, this.top);
    this.top.addChild(this.face);
  }

  /** A new press bottoms the spring at once. */
  press() {
    this.struck = true;
  }

  /** Redraw only for a new outline or new material. All motion is on the assembled face. */
  lay(box: PadBox, tone: number, dt: number, preview = false) {
    const changed = this.last !== box || this.tone !== tone;
    if (changed) {
      this.last = box;
      this.tone = tone;
      this.shape(box, tone);
    }
    // A pause can discard a preview before the tick ever loads the spring.
    this.pressure = this.struck ? 1 : Math.max(0, this.pressure - dt * 9);
    this.struck = false;
    this.top.y = preview ? this.depth : this.depth * this.pressure;
    return changed;
  }

  /** Where the word and timing rings sit, above the bevel. */
  get faceHeight() {
    return this.height;
  }

  private shape(box: PadBox, tone: number) {
    const { x, y, w, h, ui } = box;
    this.view.position.set(x, y);
    this.depth = Math.min(8 * ui, h * 0.09);
    this.height = h - this.depth;
    const H = this.height;
    const r = Math.min(21 * ui, H * 0.31);
    const edge = Math.min(ui * 3, r * 0.22);
    if (this.side) {
      this.base.y = this.depth;
      bootKey(this.base, this.face, this.side, w, H, edge, tone);
      return;
    }
    this.base.clear().roundRect(0, this.depth, w, H, r).fill(tone);
    this.spareCentre(w, r, edge);
    this.base
      .roundRect(0, this.depth, w, H, r)
      .fill({ color: INK, alpha: 0.53 });
    this.spareCentre(w, r, edge);
    this.base
      .roundRect(0, this.depth, w, H, r)
      .stroke({ color: INK, width: edge * 1.6 })
      .roundRect(r, H, edge * 1.55, this.depth, edge / 2)
      .roundRect(w - 1.45 * r, H, edge * 2, this.depth, edge / 2)
      .fill({ color: INK, alpha: 0.4 });
    this.face
      .clear()
      .roundRect(0, 0, w, H, r)
      .fill(tone)
      .stroke({ color: INK, width: edge * 1.4 })
      .moveTo(edge, H - r)
      .quadraticCurveTo(edge, H - edge, r, H - edge)
      .lineTo(w - r, H - edge)
      .quadraticCurveTo(w - edge, H - edge, w - edge, H - r)
      .lineTo(w - edge, H * 0.55)
      .quadraticCurveTo(w - edge, H - 3.3 * edge, w - r, H - 3.3 * edge)
      .lineTo(r, H - 3.3 * edge)
      .quadraticCurveTo(edge, H - 3.3 * edge, edge, H * 0.55)
      .closePath()
      .fill({ color: INK, alpha: 0.2 });
    this.glaze(w, H, r, edge);
  }

  // The face always covers the centre of the plinth, whether raised or pressed.
  private spareCentre(width: number, r: number, e: number) {
    const h = this.height - this.depth - 2 * e;
    if (width - 2 * r > 1 && h > 1)
      this.base.rect(r, this.depth + e, width - 2 * r, h).cut();
  }

  private glaze(w: number, h: number, r: number, e: number) {
    this.face
      .moveTo(e, r)
      .quadraticCurveTo(e, e, r, e)
      .lineTo(w - r, e)
      .quadraticCurveTo(w - e, e, w - e, r)
      .lineTo(w - e, h * 0.35)
      .quadraticCurveTo(w * 0.5, h * 0.22, r, h * 0.48)
      .quadraticCurveTo(e, h * 0.51, e, r)
      .fill({ color: 0xffffff, alpha: 0.15 })
      .roundRect(e, e, w - e * 2, h - e * 2, r - e)
      .stroke({ color: 0xfff5ca, alpha: 0.54, width: e * 0.72 })
      .moveTo(e * 2, r)
      .quadraticCurveTo(e * 2.3, e * 2.1, r, e * 2.1)
      .lineTo(r + w * 0.1, e * 2.1)
      .stroke({ color: 0xfffbe9, width: e * 1.4, cap: 'round' })
      .circle(r + w * 0.1 + e * 2.5, e * 2.1, e * 0.73)
      .fill(0xfffbe9)
      .moveTo(w - e * 2, h - r)
      .quadraticCurveTo(w - e * 2.4, h - e * 2, w - r, h - e * 2)
      .stroke({ color: 0xfff5ca, width: e * 0.9, cap: 'round', alpha: 0.7 });
  }
}
