import { Container, Text } from 'pixi.js';
import type { FuryState, Side } from '../sim/types/types';
import { SideHint } from './controls/hint';
import { fitWord } from './controls/keycap';
import { DISPLAY_FONT, splitCallout } from './popups';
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
  /** Smaller cards do not interrupt a bigger one. */
  minor?: boolean;
  /** Same charge headline each time, a different move underneath. */
  ready?: true;
  /** Full-strength actors whose names appear on this opening card. */
  billing?: 1 | 2;
}

function openingBeat(s: FuryState, expected: number, portrait: boolean) {
  let actors = 0;
  let beat = 'title';
  for (const e of s.enemies) {
    if (e.kind !== 'boss') continue;
    if (e.hp < e.maxHp) return 'fight';
    actors++;
    if (!portrait && e.count === 0 && e.path.type === 'arc') beat = 'stunt';
  }
  if (actors !== expected) return 'fight';
  return beat;
}

function headlineArea(s: FuryState, layout: Layout, introducing: boolean) {
  if (s.phase !== 'boss') return layout.sky;
  if (introducing && !s.meter.special && !layout.portrait)
    return layout.sky.opening;
  return layout.sky.bout;
}

/** The announcer: title cards that slam in over the middle of the playfield. */
export class Banner {
  readonly view = new Container();
  private readonly normal = line(72);
  private ready: Text | null = null;
  private title = this.normal;
  private readonly sub = line(30);
  private readonly hint = new SideHint(line(34));
  private card: Card | null = null;
  private area: Layout['sky']['bout'] | null = null;
  private age = 0;
  private span = 0;
  private hinting = false;
  private readonly pending: Card[] = [];

  constructor() {
    this.view.addChild(this.title, this.sub, this.hint.view);
    this.title.visible = false;
    this.sub.visible = false;
  }

  /** Shows a card, replacing a minor one but never cutting off a major one. */
  show(card: Card) {
    const busy = this.age < this.span;
    if (busy && card.minor && !this.card?.minor) return;
    const title = card.ready
      ? (this.ready ??= this.view.addChildAt(line(72), 1))
      : this.normal;
    if (this.title !== title) {
      this.title.visible = false;
      this.title = title;
    }
    this.card = card;
    this.area = null;
    this.title.tint = card.color ?? 0xffffff;
    this.age = 0;
    this.span = card.span ?? 1.6;
  }

  /** Lines a card up to follow whatever is showing now. */
  queue(card: Card) {
    this.pending.push(card);
  }

  /** Brings on the next card in line, which need not wait for a minor one. */
  private advance() {
    if (this.age < this.span && !this.card?.minor) return;
    const next = this.pending.shift();
    if (next) this.show(next);
  }

  /** On shallow stages the opening stunt crosses the title's entire lane. */
  private cue(s: FuryState, portrait: boolean, dt: number, stunt: boolean) {
    if (stunt && this.card?.minor) this.age = this.span;
    if (this.age < this.span && this.card?.billing) {
      const beat = openingBeat(s, this.card.billing, portrait);
      if (beat === 'stunt') {
        this.span -= dt;
        return false;
      }
      if (beat === 'fight') this.age = this.span;
    }
    this.age += dt;
    this.advance();
    return this.age < this.span;
  }

  /** Sets or clears the standing instruction shown to a first-time player. */
  prompt(text: string | null, side: Side | null = null) {
    this.hinting = text !== null;
    if (text !== null) this.hint.set(text, side);
  }

  /** Drifting hit labels yield this space only while there is something to read. */
  get speaking() {
    return this.title.visible || this.hint.view.visible;
  }

  /** The opening names give way to the health bars at the first injury or interruption. */
  get introducing() {
    return this.age < this.span && this.card?.billing !== undefined;
  }

  private get subtitleShare() {
    return this.introducing && this.sub.text.includes('\n') ? 0.47 : 0.32;
  }

  private wrap(area: Layout['sky']['bout'], ui: number) {
    if (this.area === area || !this.card) return;
    const width = (area.right - area.left) / ui;
    this.title.text = this.card.billing
      ? this.card.title
      : splitCallout(this.card.title, width / 10);
    this.sub.text = splitCallout(this.card.sub ?? '', width / 7);
    this.area = area;
  }

  /** Fit the whole stroke, including the tilted corners at the top of the slam. */
  update(s: FuryState, layout: Layout, dt: number, stunt = false) {
    const live = this.cue(s, layout.portrait, dt, stunt);
    this.title.visible = live;
    this.sub.visible = live && !!this.card?.sub;
    this.hint.view.visible = this.hinting && !live;
    if (!live && !this.hint.view.visible) return;
    const { ui } = layout;
    const sky = headlineArea(s, layout, this.introducing);
    const { density } = layout.board;
    const x = (sky.left + sky.right) / 2;
    const width = sky.right - sky.left;
    const room = sky.bottom - sky.top;
    if (this.hint.view.visible) {
      const y = sky.top + room * 0.5;
      this.hint.fit(x, y, width, Math.min(82 * ui, room), density);
      return;
    }
    this.wrap(sky, ui);
    const withSub = this.sub.visible;
    const headline = this.card?.minor ? 53 : 81;
    const rise = Math.max(0, 1 - this.age / 0.16);
    const squash = Math.max(0, 1 - Math.abs(this.age - 0.11) * 13);
    const share = this.subtitleShare;
    const size = Math.min(
      headline * ui,
      room * (withSub ? 0.92 - share : 0.87),
    );
    const subtitle = withSub ? Math.min(40 * ui, room * share) : 0;
    fitWord(this.title, x, 0, width, size, density, 1.24);
    const wide = Math.max(1, this.title.width);
    const impact = 1 + rise * 0.24 - squash * 0.13;
    const tilt = Math.min(0.028 + 0.042 * rise, (room * 0.1) / wide);
    this.title.rotation = -tilt;
    const slack = room - subtitle - wide * tilt;
    this.title.scale.y *= Math.min(
      impact,
      slack / Math.max(1, this.title.height),
    );
    const block = this.title.height + wide * tilt;
    this.title.y = sky.top + (room - subtitle) * 0.5;
    const alpha = Math.min(1, (1 - this.age / this.span) * 5);
    this.title.alpha = alpha;
    if (!withSub) return;
    const y = this.title.y + (block + subtitle) * 0.5;
    fitWord(this.sub, x, y, width, subtitle, density);
    this.sub.alpha = alpha;
  }
}
