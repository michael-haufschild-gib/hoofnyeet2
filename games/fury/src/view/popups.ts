import { Container, Text, TextStyle } from 'pixi.js';
import type { Layout } from './stage';

interface Popup {
  text: Text;
  label: string;
  /** Original point of impact, independent of nudges around other labels. */
  x: number;
  y: number;
  life: number;
  span: number;
  vy: number;
  size: number;
  /** Fitted scale, zero until the first frame lays the text out. */
  base: number;
  /** Half extents at the peak of the pop, including its tilt. */
  w: number;
  h: number;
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

/** A neighbouring spot, in multiples of the label's own width and height. */
const NUDGES = [
  [0, 0],
  [0, -1],
  [1, 0],
  [-1, 0],
  [0, -2],
  [0, 1],
  [1, -1],
  [-1, -1],
  [0, -3],
] as const;

/** Font every in-canvas label is set in. */
export const DISPLAY_FONT = 'Lilita One, Arial Rounded MT Bold, sans-serif';

/**
 * Round up to the nearest quarter at the largest displayed size, keeping
 * thin strokes even on small type. A tier change then needs no repaint.
 */
export function rasterLabel(text: Text, peak: number, density: number) {
  const fitted = Math.ceil(peak * density * 4) / 4;
  const resolution = Math.min(density, Math.max(0.75, fitted));
  if (text.resolution !== resolution) text.resolution = resolution;
}

/** Break a long punchline at its middle word before the type gets too small to read. */
export function splitCallout(words: string, columns: number) {
  if (words.length <= columns || words.includes('\n')) return words;
  const half = Math.floor(words.length / 2);
  const a = words.lastIndexOf(' ', half);
  const b = words.indexOf(' ', half);
  const split = b < 0 || half - a < b - half ? a : b;
  return split < 0
    ? words
    : words.slice(0, split) + '\n' + words.slice(split + 1);
}

/**
 * Give the pony's face a clear centre strip all the way up. Where there
 * is room, keep the running death count readable beside the hit labels too.
 */
export function hitLabelArea(layout: Layout, x: number, speaking: boolean) {
  const { board, sky, ground, zoom, cx, ui } = layout;
  const west = x < cx;
  const right = west ? cx - sky.gap : board.right;
  let left = west ? board.left : cx + sky.gap;
  let top =
    (speaking ? Math.max(sky.bottom, board.bottom) : board.bottom) + 3 * ui;
  let bottom = ground - 108 * zoom;
  if (west && !sky.stack) left += 180 * sky.signScale;
  if (west && sky.stack) {
    const above = sky.signTop - 5 * sky.signScale;
    const below = sky.signTop + 108 * sky.signScale + 3 * ui;
    bottom = ground - 96 * zoom;
    if (above - top > bottom - below) bottom = above;
    else top = Math.max(top, below);
  }
  return { left, right, top, bottom };
}

function inside(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

/** Short labels that pop out of a hit and drift upwards, in screen pixels. */
export class Popups {
  private readonly layer: Container;
  private readonly active: Popup[] = [];
  private readonly spare: Text[] = [];
  private readonly style = new TextStyle({
    fontFamily: DISPLAY_FONT,
    fontSize: 40,
    fill: 0xffffff,
    stroke: { color: 0x1c0a14, width: 7, join: 'round' },
    align: 'center',
    padding: 8,
  });
  private layout: Layout | null = null;
  private speaking = false;

  constructor(layer: Container) {
    this.layer = layer;
  }

  private obtain() {
    const reused = this.spare.pop();
    if (reused) return reused;
    return new Text({ text: '', style: this.style, anchor: 0.5 });
  }

  /** True when the same words went up a moment ago, here or within `hush`. */
  private echoes(label: string, x: number, y: number, hush: number) {
    return this.active.some((p) => {
      if (p.label !== label) return false;
      const age = p.span - p.life;
      const near = Math.abs(p.x - x) < 90 && Math.abs(p.y - y) < 90;
      return age < hush || (near && age < 0.25);
    });
  }

  /** How clear a spot is of the earlier labels, even while they are still growing. */
  private roomAt(p: Popup, x: number, y: number) {
    let free = 1;
    for (const other of this.active) {
      if (other === p) break;
      const across = Math.abs(other.text.x - x) / (p.w + other.w);
      const up = Math.abs(other.text.y - y) / (p.h + other.h);
      free = Math.min(free, Math.max(across, up));
    }
    return free;
  }

  private place(p: Popup, layout: Layout) {
    const box = hitLabelArea(layout, p.x, this.speaking);
    const { text } = p;
    const width = Math.max(1, box.right - box.left);
    const height = Math.max(1, box.bottom - box.top);
    text.text = splitCallout(p.label, width / (8 * layout.ui));
    text.scale.set(1);
    const w = text.width + text.height * Math.abs(text.rotation);
    const h = text.height + text.width * Math.abs(text.rotation);
    const peak = Math.min(
      width / Math.max(w, 1),
      height / Math.max(h, 1),
      (p.size * 1.2) / 40,
    );
    p.base = peak / 1.2;
    rasterLabel(text, peak, layout.board.density);
    p.w = w * peak * 0.5;
    p.h = h * peak * 0.5;
    const top = box.top + p.h;
    const room = Math.max(0, height - 2 * p.h);
    const lift = Math.min(room * 0.24, 32 * layout.ui);
    let best = -1;
    for (const [dx, dy] of NUDGES) {
      const x = inside(
        p.x + dx * (p.w * 2 + 3),
        box.left + p.w,
        box.right - p.w,
      );
      const y = inside(p.y + dy * (p.h * 2 + 2), top + lift, top + room);
      const free = this.roomAt(p, x, y);
      if (free <= best) continue;
      text.position.set(x, y);
      best = free;
      if (best >= 1) break;
    }
    p.vy = -Math.min(70, (text.y - top) / p.life);
  }

  /** Shows a label at a screen position, unless it would only repeat one. */
  show(label: string, x: number, y: number, style: PopupStyle = {}) {
    if (this.echoes(label, x, y, style.hush ?? 0)) return;
    if (this.active.length >= 14) this.retire(0);
    const text = this.obtain();
    text.visible = true;
    text.tint = style.color ?? 0xffffff;
    text.rotation = ((this.active.length % 3) - 1) * 0.05;
    this.layer.addChild(text);
    const span = style.span ?? 0.75;
    this.active.push({
      text,
      label,
      x,
      y,
      life: span,
      span,
      size: style.size ?? 30,
      vy: 0,
      base: 0,
      w: 0,
      h: 0,
    });
  }

  private retire(index: number) {
    const [popup] = this.active.splice(index, 1);
    if (!popup) return;
    // The layer destroys pooled labels along with the ones still floating.
    popup.text.visible = false;
    this.spare.push(popup.text);
  }

  /** Reproject an old hit from its original world position after a rotation. */
  private reflow(p: Popup, layout: Layout, newlySpeaking: boolean) {
    const prev = this.layout;
    if (p.base > 0 && prev && prev !== layout) {
      const scale = layout.zoom / prev.zoom;
      p.x = layout.cx + (p.x - prev.cx) * scale;
      p.y = layout.ground + (p.y - prev.ground) * scale;
    }
    if (p.base === 0 || prev !== layout || newlySpeaking) this.place(p, layout);
  }

  /** Floats and fades every label, yielding the punchline on its first frame. */
  update(dt: number, layout: Layout, speaking: boolean) {
    const newlySpeaking = speaking && !this.speaking;
    this.speaking = speaking;
    for (let i = 0; i < this.active.length; i += 1) {
      const p = this.active[i];
      if (!p) continue;
      this.reflow(p, layout, newlySpeaking);
      p.life -= dt;
      if (p.life <= 0) {
        this.retire(i);
        i -= 1;
        continue;
      }
      const age = 1 - p.life / p.span;
      const pop =
        age < 0.15 ? 0.6 + (age / 0.15) * 0.6 : 1.2 - Math.min(0.2, age);
      p.text.scale.set(p.base * pop);
      p.text.y += p.vy * dt;
      p.text.alpha = Math.min(1, p.life / (p.span * 0.35));
    }
    this.layout = layout;
  }
}
