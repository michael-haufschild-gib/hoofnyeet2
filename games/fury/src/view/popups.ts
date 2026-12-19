import { BitmapText, type Container, type Text, TextStyle } from 'pixi.js';
import { FURY_LETTERS } from './controls/print';
import type { FuryEvent, Side } from '../sim/types/types';
import { hitLabelArea, type HitLabelRoom, type Layout } from './stage';

type Award = Extract<FuryEvent, { type: 'kill' | 'coins' | 'scatter' }>;

class Credit {
  readonly side: Side;
  readonly coins: boolean;
  readonly text: BitmapText;
  /** Everything paid since the last print, including identical prizes. */
  pending = 0;
  total = 0;
  prints = 0;
  cool = 0;
  life = 0;
  peak = 0;
  tall = 0;
  bottom = 0;

  constructor(side: Side, coins: boolean, text: BitmapText) {
    this.side = side;
    this.coins = coins;
    this.text = text;
  }
}

interface Popup {
  text: BitmapText;
  label: string;
  /** Point of impact, independent of the other words sharing this side. */
  x: number;
  y: number;
  life: number;
  span: number;
  vy: number;
  size: number;
  /** Fitted scale, zero until the first frame lays the text out. */
  base: number;
  /** Unscaled extents, including the tilt, independent of neighbouring labels. */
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

/** Font every in-canvas label is set in. */
export const DISPLAY_FONT = 'Lilita One, Arial Rounded MT Bold, sans-serif';

/**
 * Round up to the nearest quarter at the largest displayed size, keeping
 * thin strokes even on small type. A tier change then needs no repaint.
 */
export function rasterLabel(
  text: Text | BitmapText,
  peak: number,
  density: number,
) {
  if (text instanceof BitmapText) return;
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

function sameWing(layout: Layout | null, a: number, b: number) {
  if (!layout) return Math.abs(a - b) < 90;
  return a < layout.cx ? b < layout.cx : b >= layout.cx;
}

function inside(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

/** Short labels that pop out of a hit and drift upwards, in screen pixels. */
export class Popups {
  private readonly layer: Container;
  private readonly active: Popup[] = [];
  private readonly credits: Credit[] = [];
  private readonly lane: Popup[] = [];
  private readonly spare: BitmapText[] = [];
  private readonly style: TextStyle;
  private layout: Layout | null = null;
  private room: HitLabelRoom = 'wave';
  private swallowed: Side | 0 = 0;

  constructor(layer: Container) {
    this.layer = layer;
    this.style = new TextStyle({
      fontFamily: FURY_LETTERS.name,
      fontSize: 40,
      fill: 0xffffff,
      stroke: { color: 0x1c0a14, width: 7, join: 'round' },
      align: 'center',
      // The atlas has its own padding. Leave room between the individually outlined letters.
      letterSpacing: 0.5,
    });
  }

  private obtain() {
    return (
      this.spare.pop() ?? new BitmapText({ style: this.style, anchor: 0.5 })
    );
  }

  private credit(ev: Award) {
    const coins = ev.type === 'coins';
    const side = coins ? (ev.x < 0 ? -1 : 1) : ev.side;
    for (const c of this.credits)
      if (c.side === side && c.coins === coins) return c;
    const text = this.obtain();
    text.rotation = 0;
    text.visible = false;
    this.layer.addChild(text);
    const slot = new Credit(side, coins, text);
    this.credits.push(slot);
    return slot;
  }

  /** Pool the purse and the points independently, one of each per hoof. */
  award(ev: Award) {
    const n = ev.type === 'coins' ? ev.n : ev.points;
    if (n <= 0) return;
    const c = this.credit(ev);
    if (c.life <= 0) {
      c.prints = 0;
      c.cool = 0;
    }
    if (!c.prints && !c.pending) c.text.tint = c.coins ? 0xffd75a : 0xffffff;
    if (ev.type === 'kill' && ev.chain > 1) c.text.tint = 0xffe066;
    c.pending += n;
    c.life = 0.82;
  }

  private fitCredit(c: Credit, layout: Layout) {
    const { ui } = layout;
    const box = hitLabelArea(layout, layout.cx + c.side, this.room);
    const { payTop: top, payHeight: height } = box;
    const { text, coins } = c;
    text.scale.set(1);
    const width = box.right - box.left;
    const join = box.left + width * 0.59;
    const space = width * (coins ? 0.41 : 0.59) - 2 * ui;
    const max = Math.min(height / text.height, coins ? 0.48 : 0.59);
    c.peak = Math.min(max, space / text.width);
    c.tall = box.boss ? Math.min(max, c.peak * 1.3) : c.peak;
    const dx = ui + text.width * c.peak * 0.5;
    text.position.set(join + (coins ? dx : -dx), top + height * 0.5);
    c.bottom = top + height + ui;
  }

  /** A busy lane banks its final total for one print before the next pot starts. */
  private settle(c: Credit, dt: number, layout: Layout, refit: boolean) {
    if (c.life <= 0) return;
    c.life -= dt;
    c.cool -= dt;
    const { text } = c;
    text.visible = c.life > 0;
    if (c.pending && c.cool <= 0) {
      c.total = (c.prints ? c.total : 0) + c.pending;
      c.pending = 0;
      c.prints = (c.prints + 1) % 4;
      c.cool = 0.33;
      text.text = '+' + c.total + (c.coins ? ' \u25CF' : '');
      this.fitCredit(c, layout);
    } else if (refit) this.fitCredit(c, layout);
    const pop = 0.89 + Math.max(0, c.life - 0.62) * 0.55;
    text.scale.set(c.peak * pop, c.tall * pop);
    text.alpha = inside(c.life * 4, 0, 1);
  }

  /** Freshen a repeated cry on the same side without printing a stack of PERFECTs. */
  private echoes(label: string, x: number, y: number, hush: number) {
    for (const p of this.active) {
      if (p.label !== label) continue;
      const age = p.span - p.life;
      if (age < hush) return true;
      if (!sameWing(this.layout, p.x, x)) continue;
      if (age < 0.25) return true;
      p.life = p.span * 0.9;
      p.x = x;
      p.y = y;
      p.base = 0;
      return true;
    }
    return false;
  }

  /** Include the leaning corners when grouping the cries into lanes. */
  private measure(p: Popup, layout: Layout, across: number) {
    const { text } = p;
    text.text = splitCallout(p.label, across / (8 * layout.ui));
    text.scale.set(1);
    const tilt = Math.abs(text.rotation);
    p.w = Math.max(1, text.width + text.height * tilt);
    p.h = Math.max(1, text.height + text.width * tilt);
  }

  /** The lift and the overshoot both stay inside the space given to these words. */
  private place(p: Popup, x: number, y: number, w: number, h: number) {
    const peak = Math.min(w / p.w, h / p.h, (p.size * 1.2) / 40);
    const half = p.w * peak * 0.5;
    const top = y + p.h * peak * 0.5;
    const room = Math.max(0, h - p.h * peak);
    const lift = p.base ? 0 : Math.min(room * 0.24, 32);
    const start = p.base ? p.text.y : p.y;
    p.base = peak / 1.2;
    p.text.position.set(
      inside(p.x, x + half, x + w - half),
      inside(start, top + lift, top + room),
    );
    p.vy = -Math.min(70, (p.text.y - top) / p.life);
  }

  private space(layout: Layout, side: Side) {
    const box = hitLabelArea(layout, layout.cx + side, this.room);
    for (const c of this.credits)
      if (c.side === side && c.life > 0) box.top = Math.max(box.top, c.bottom);
    return box;
  }

  /** A ticket lasts longer than a grade. Keep the fresh hit at reading size. */
  private trim(height: number, ui: number) {
    const limit = Math.max(1, Math.floor(height / (18 * ui)));
    if (this.lane.length <= limit) return;
    this.lane.sort((a, b) => a.span - b.span || b.life - a.life);
    for (const old of this.lane.splice(limit)) old.life = 0;
  }

  /** A second column on wide phones leaves room to read a ticket through a BOOM. */
  private lineUp(layout: Layout, side: Side) {
    const { lane } = this;
    lane.length = 0;
    for (const p of this.active)
      if (sameWing(layout, p.x, layout.cx + side)) lane.push(p);
    if (!lane.length) return;
    const box = this.space(layout, side);
    if (box.boss) this.trim(box.bottom - box.top, layout.ui);
    const last = lane.at(-1);
    if (!last) return;
    const across = box.right - box.left;
    const cols = lane.length > 2 && across >= 150 * layout.ui ? 2 : 1;
    const rows = Math.ceil(lane.length / cols);
    const high = Math.min(72 * layout.ui, (box.bottom - box.top) / rows);
    const start = last.y - high * (rows - 0.5);
    box.top = inside(start, box.top, box.bottom - rows * high);
    this.stack(layout, cols, high, box);
  }

  private stack(
    layout: Layout,
    cols: number,
    high: number,
    box: ReturnType<typeof hitLabelArea>,
  ) {
    const across = box.right - box.left;
    const { lane } = this;
    for (let i = 0; i < lane.length; i++) {
      const p = lane[i];
      if (!p) continue;
      if (!p.base || this.layout !== layout) this.measure(p, layout, across);
      const alone = i + 1 === lane.length && i % cols === 0;
      const width = alone ? across : across / cols;
      const x = box.left + (i % cols) * width;
      const y = box.top + Math.floor(i / cols) * high;
      this.place(p, x, y, width - 1, Math.max(1, high - 1));
    }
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
  private reflow(layout: Layout) {
    const prev = this.layout;
    let fresh = false;
    for (const p of this.active) {
      if (!p.base) fresh = true;
      else if (prev && prev !== layout) {
        const scale = layout.zoom / prev.zoom;
        p.x = layout.cx + (p.x - prev.cx) * scale;
        p.y = layout.ground + (p.y - prev.ground) * scale;
        p.base = 0;
      }
    }
    return fresh;
  }

  private settleCredits(dt: number, layout: Layout, refit: boolean) {
    let occupied = refit;
    for (const c of this.credits) {
      if (c.side === this.swallowed) {
        // One payout at the belch, even if the first kills are already a second old.
        c.text.visible = false;
        c.cool = 0;
        c.bottom = 0;
        if (!c.pending) c.life = 0;
        continue;
      }
      if (c.life > 0 && !c.text.visible) occupied = true;
      this.settle(c, dt, layout, refit);
    }
    return occupied;
  }

  private float(p: Popup, dt: number) {
    const age = 1 - p.life / p.span;
    const pop =
      age < 0.15 ? 0.6 + (age / 0.15) * 0.6 : 1.2 - Math.min(0.2, age);
    p.text.scale.set(p.base * pop);
    p.text.y += p.vy * dt;
    p.text.alpha = Math.min(1, p.life / (p.span * 0.35));
  }

  /** Reclaim the centre between hits so a fading card cannot yank a score sideways. */
  private reserve(room: HitLabelRoom) {
    if (room !== 'boss' || this.room !== 'wings') return room;
    if (this.active.some((p) => p.base > 0)) return 'wings';
    return this.credits.some((c) => c.text.visible) ? 'wings' : 'boss';
  }

  /** Floats and fades every label, yielding the punchline on its first frame. */
  update(
    dt: number,
    layout: Layout,
    next: HitLabelRoom,
    swallowed: Side | 0 = 0,
  ) {
    const room = this.reserve(next);
    this.layer.visible = room !== 'hidden';
    const refit =
      room !== this.room ||
      layout !== this.layout ||
      this.swallowed !== swallowed;
    this.room = room;
    this.swallowed = swallowed;
    const occupied = this.settleCredits(dt, layout, refit);
    if (this.reflow(layout) || occupied) {
      this.lineUp(layout, -1);
      this.lineUp(layout, 1);
    }
    for (let i = 0; i < this.active.length; i += 1) {
      const p = this.active[i];
      if (!p) continue;
      p.text.visible = (p.x < layout.cx ? -1 : 1) !== swallowed;
      p.life -= dt;
      if (p.life <= 0) {
        this.retire(i);
        i -= 1;
        continue;
      }
      this.float(p, dt);
    }
    this.layout = layout;
  }
}
