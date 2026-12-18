import { Container, Text } from 'pixi.js';
import { fitWord } from './controls/keycap';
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

  /** Drop into the sky between the meters and the tallest attackers. */
  update(layout: Layout, dt: number) {
    this.age += dt;
    this.advance();
    const live = this.age < this.span;
    this.title.visible = live;
    this.sub.visible = live && this.sub.text !== '';
    this.hint.visible = this.hinting && !live;
    if (!live && !this.hint.visible) return;
    const { ui, board, lane } = layout;
    const x = (board.left + board.right) / 2;
    const width = board.right - board.left - 8 * ui;
    const room = Math.max(42 * ui, lane - board.bottom - 6 * ui);
    if (this.hint.visible) {
      const y = board.bottom + room * 0.5;
      fitWord(this.hint, x, y, width, Math.min(82 * ui, room));
      return;
    }

    const withSub = this.sub.visible;
    const headline = this.minor ? 53 : 81;
    const rise = Math.max(0, 1 - this.age / 0.16);
    const squash = Math.max(0, 1 - Math.abs(this.age - 0.11) * 13);
    const size = Math.min(headline * ui, room * (withSub ? 0.72 : 0.93));
    const subtitle = withSub ? Math.min(35 * ui, room * 0.3) : 0;
    fitWord(this.title, x, 0, width, size);
    const impact = 1 + rise * 0.24 - squash * 0.13;
    this.title.scale.y *= impact;
    this.title.rotation = -0.028 - 0.042 * rise;
    const block = this.title.height + subtitle;
    const breath = Math.max(0, room - block) * (this.minor ? 0.56 : 0.35);
    this.title.y = board.bottom + breath + this.title.height / 2;
    const alpha = Math.min(1, (1 - this.age / this.span) * 5);
    this.title.alpha = alpha;
    if (!withSub) return;
    const y = this.title.y + (this.title.height + subtitle) * 0.5;
    fitWord(this.sub, x, y, width, subtitle);
    this.sub.alpha = alpha;
  }
}
