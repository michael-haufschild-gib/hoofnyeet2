import { Container, Text } from 'pixi.js';

interface Popup {
  text: Text;
  life: number;
  span: number;
  vy: number;
  base: number;
}

/** How one floating label looks. */
export interface PopupStyle {
  color?: number;
  size?: number;
  /** Seconds on screen. */
  span?: number;
  /** Seconds the same words stay unsaid anywhere, however far apart. */
  hush?: number;
}

/** Where a label goes when its first choice of spot is taken. */
const NUDGES = [
  [0, 0],
  [0, -24],
  [62, -8],
  [-62, -8],
  [0, -48],
  [112, -10],
  [-112, -10],
  [0, -72],
] as const;

/** Font every in-canvas label is set in. */
export const DISPLAY_FONT = 'Lilita One, Arial Rounded MT Bold, sans-serif';

/** Short labels that pop out of a hit and drift upwards, in screen pixels. */
export class Popups {
  private readonly layer: Container;
  private readonly active: Popup[] = [];
  private readonly spare: Text[] = [];
  /** Width of the screen in pixels, which no label is allowed to leave. */
  wide = 0;

  constructor(layer: Container) {
    this.layer = layer;
  }

  private obtain() {
    const reused = this.spare.pop();
    if (reused) return reused;
    const text = new Text({
      text: '',
      style: {
        fontFamily: DISPLAY_FONT,
        fontSize: 40,
        fill: 0xffffff,
        stroke: { color: 0x1c0a14, width: 7, join: 'round' },
        align: 'center',
        padding: 8,
      },
    });
    text.anchor.set(0.5);
    return text;
  }

  /** True when the same words went up a moment ago, here or within `hush`. */
  private echoes(label: string, x: number, y: number, hush: number) {
    return this.active.some((popup) => {
      if (popup.text.text !== label) return false;
      const age = popup.span - popup.life;
      if (age < hush) return true;
      const near =
        Math.abs(popup.text.x - x) < 90 && Math.abs(popup.text.y - y) < 90;
      return near && age < 0.25;
    });
  }

  /** How clear a spot is: 1 or more when no hanging label reaches it. */
  private roomAt(x: number, y: number, wide: number) {
    let free = 9;
    for (const popup of this.active) {
      const room = Math.max(76, (wide + popup.text.width) / 2 - 10);
      const across = Math.abs(popup.text.x - x) / room;
      const up = Math.abs(popup.text.y - y) / 22;
      free = Math.min(free, Math.max(across, up));
    }
    return free;
  }

  /**
   * The first spot near `x, y` where a label `wide` pixels across is clear
   * of the labels already hanging, or failing that the least crowded one.
   */
  private clearOf(x: number, y: number, wide: number) {
    let best = { x, y };
    let most = -1;
    for (const [dx, dy] of NUDGES) {
      const spot = { x: this.inside(x + dx, wide), y: y + dy };
      const free = this.roomAt(spot.x, spot.y, wide);
      if (free >= 1) return spot;
      if (free > most) {
        most = free;
        best = spot;
      }
    }
    return best;
  }

  /** Pulls a label `span` pixels across back in from the edge of the screen. */
  private inside(x: number, span: number) {
    const edge = span / 2 + 6;
    if (this.wide < edge * 2) return x;
    return Math.max(edge, Math.min(this.wide - edge, x));
  }

  /** Shows a label at a screen position, unless it would only repeat one. */
  show(label: string, x: number, y: number, style: PopupStyle = {}) {
    if (this.echoes(label, x, y, style.hush ?? 0)) return;
    if (this.active.length >= 14) this.retire(0);
    const text = this.obtain();
    text.text = label;
    text.tint = style.color ?? 0xffffff;
    const base = (style.size ?? 30) / 40;
    text.scale.set(base);
    const at = this.clearOf(x, y, text.width);
    text.position.set(at.x, at.y);
    text.rotation = ((this.active.length % 3) - 1) * 0.06;
    this.layer.addChild(text);
    const span = style.span ?? 0.75;
    this.active.push({ text, life: span, span, vy: -70, base });
  }

  private retire(index: number) {
    const [popup] = this.active.splice(index, 1);
    if (!popup) return;
    this.layer.removeChild(popup.text);
    this.spare.push(popup.text);
  }

  /** Floats and fades every label. */
  update(dt: number) {
    for (let i = this.active.length - 1; i >= 0; i -= 1) {
      const popup = this.active[i];
      if (!popup) continue;
      popup.life -= dt;
      const age = 1 - popup.life / popup.span;
      const pop =
        age < 0.15 ? 0.6 + (age / 0.15) * 0.6 : 1.2 - Math.min(0.2, age);
      popup.text.scale.set(popup.base * pop);
      popup.text.y += popup.vy * dt;
      popup.text.alpha = Math.min(1, popup.life / (popup.span * 0.35));
      if (popup.life <= 0) this.retire(i);
    }
  }
}
