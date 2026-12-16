import { Container, Text } from 'pixi.js';
import { uiScale } from './hud';
import { DISPLAY_FONT } from './popups';
import type { Layout } from './stage';

function line(size: number) {
  const text = new Text({
    text: '',
    style: {
      fontFamily: DISPLAY_FONT,
      fontSize: size,
      fill: 0xffffff,
      align: 'center',
      stroke: { color: 0x1c0a14, width: size / 6, join: 'round' },
      dropShadow: { color: 0x000000, alpha: 0.5, blur: 0, distance: 6 },
      padding: 10,
    },
  });
  text.anchor.set(0.5);
  return text;
}

/** One announcement: a headline, an optional line under it, and its colour. */
export interface Card {
  title: string;
  sub?: string;
  color?: number;
  /** Seconds on screen. */
  span?: number;
  /** Smaller cards sit lower and do not interrupt a bigger one. */
  minor?: boolean;
}

/** The announcer: title cards that slam in over the middle of the playfield. */
export class Banner {
  readonly view = new Container();
  private readonly title = line(72);
  private readonly sub = line(30);
  private readonly hint = line(34);
  private age = 0;
  private span = 0;
  private minor = false;
  private hinting = false;
  private readonly pending: Card[] = [];

  constructor() {
    this.view.addChild(this.title, this.sub, this.hint);
    this.title.visible = false;
    this.sub.visible = false;
    this.hint.visible = false;
  }

  /** Shows a card, replacing a minor one but never cutting off a major one. */
  show(card: Card) {
    const busy = this.age < this.span;
    if (busy && card.minor && !this.minor) return;
    this.title.text = card.title;
    this.title.tint = card.color ?? 0xffffff;
    this.sub.text = card.sub ?? '';
    this.age = 0;
    this.span = card.span ?? 1.6;
    this.minor = card.minor ?? false;
  }

  /** Lines a card up to follow whatever is showing now. */
  queue(card: Card) {
    this.pending.push(card);
  }

  /** Brings on the next card in line, which need not wait for a minor one. */
  private advance() {
    if (this.age < this.span && !this.minor) return;
    const next = this.pending.shift();
    if (next) this.show(next);
  }

  /** Sets or clears the standing instruction shown to a first-time player. */
  prompt(text: string | null) {
    this.hinting = text !== null;
    if (text !== null && this.hint.text !== text) this.hint.text = text;
  }

  /** Animates the current card for this frame. */
  update(layout: Layout, time: number, dt: number) {
    const ui = uiScale(layout);
    this.age += dt;
    this.advance();
    const live = this.age < this.span;
    this.title.visible = live;
    this.sub.visible = live && this.sub.text !== '';
    this.hint.visible = this.hinting && !live;
    this.hint.position.set(layout.cx, layout.play * 0.36);
    const wide = this.hint.width / Math.max(0.01, this.hint.scale.x);
    const snug = Math.min(ui, (layout.width * 0.9) / Math.max(1, wide));
    this.hint.scale.set(snug * (1 + Math.sin(time * 6) * 0.03));
    if (!live) return;
    const k = this.age / this.span;
    const slam = this.age < 0.12 ? 2.2 - (this.age / 0.12) * 1.2 : 1;
    const scale = ui * (this.minor ? 0.5 : 0.8) * slam;
    const fit = Math.min(
      1,
      (layout.width * 0.92) /
        Math.max(1, (this.title.width / this.title.scale.x) * scale),
    );
    const alpha = k > 0.8 ? (1 - k) / 0.2 : 1;
    const y = layout.play * (this.minor ? 0.3 : 0.26);
    this.title.scale.set(scale * fit);
    this.title.position.set(layout.cx, y);
    this.title.rotation = this.minor
      ? -0.04
      : -0.03 + Math.sin(time * 3) * 0.01;
    this.title.alpha = alpha;
    const room =
      (layout.width * 0.94) / Math.max(1, this.sub.width / this.sub.scale.x);
    this.sub.scale.set(Math.min(ui * 0.8 * fit, room));
    this.sub.position.set(layout.cx, y + 56 * ui * fit);
    this.sub.alpha = alpha;
  }
}
