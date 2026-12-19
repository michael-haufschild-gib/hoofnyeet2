import { FORECAST } from '../sim/types/special';
import { SPECIAL_TICKS } from '../sim/combat/special';
import { STEP } from '../sim/tuning';
import { KNOCKOUT_CUES } from '../content/finish';
import { type BitmapText, Container, Sprite, type Texture } from 'pixi.js';
import { ease } from '../../../../packages/core/src/index';
import { ringLettering } from './controls/print';
import { isBank } from '../sim/content/roster';
import type { Enemy, FuryState } from '../sim/types/types';
import { SideHint } from './controls/hint';
import { fitWord } from './controls/keycap';
import { splitCallout } from './popups';
import type { HitLabelRoom, Layout } from './stage';

/** One announcement: a headline, an optional line under it, and its colour. */
export interface Card {
  title: string;
  sub?: string;
  color?: number;
  /** Seconds on screen. */
  span?: number;
  /** Smaller cards do not interrupt a bigger one. */
  minor?: boolean;
  /** Announces a move that also has its own cast or choreography. */
  move?: 'special' | 'orbital' | 'auto' | 'trick' | 'rampage';
  /** Short instruction under a move that interrupts the lesson. */
  lesson?: string;
  /** Same charge headline each time, a different move underneath. */
  ready?: true;
  /** Full-strength actors sharing the opening volley. */
  billing?: 1 | 2;
  /** Illustrated first and last words of a bout. */
  ink?: Texture;
}

// An interception can clear a volley without costing its owner a tooth.
function hasRound(s: FuryState, boss: Enemy) {
  if (boss.ammo > 0) return true;
  for (const e of s.enemies)
    if (e.kind === 'shot' && e.owner === boss.uid) return true;
  return false;
}

function openingBeat(s: FuryState, expected: number, portrait: boolean) {
  let actors = 0;
  let loaded = false;
  let crowded = !!s.meter.special;
  for (const e of s.enemies) {
    if (e.kind !== 'boss') continue;
    if (e.hp < e.maxHp) return 'fight';
    actors++;
    loaded ||= hasRound(s, e);
    crowded ||= e.count === 0 && e.path.type === 'arc';
  }
  if (actors !== expected || !loaded) return 'fight';
  return !portrait && crowded ? 'stunt' : 'title';
}

const LESSON_TIME = 1.2;

type Wing = keyof Layout['sky']['wings'];

/** Use the empty nameplate, or the gap under the far plate at a double bill. */
function bankBill(s: FuryState, card: Card | null): Wing | null {
  if (!card?.billing && card?.move !== 'orbital') return null;
  if (!s.enemies.some((e) => isBank(e.actor))) return null;
  if (card.billing !== 1) return 'duet';
  const boss = s.enemies.find((e) => e.kind === 'boss');
  return boss?.side === 1 ? 'left' : 'right';
}

function headlineArea(
  s: FuryState,
  layout: Layout,
  introducing: boolean,
  wing: Wing | null,
) {
  if (s.phase !== 'boss') return layout.sky;
  if (introducing && wing) return layout.sky.wings[wing];
  if (introducing && !s.meter.special && !layout.portrait)
    return layout.sky.opening;
  return introducing ? layout.sky.bout : layout.sky.ring;
}

/** The announcer: title cards that slam in over the middle of the playfield. */
export class Banner {
  readonly view = new Container();
  private readonly normal: BitmapText;
  private strike: Sprite | null = null;
  private ready: BitmapText | null = null;
  private title: BitmapText;
  private readonly sub: BitmapText;
  private readonly hint = new SideHint();
  private card: Card | null = null;
  private reminder: { line: string; left: number } | null = null;
  private wing: Wing | null = null;
  private area: Layout['sky']['bout'] | null = null;
  private age = 0;
  private span = 0;
  private readonly pending: Card[] = [];

  constructor() {
    this.normal = ringLettering(72);
    this.title = this.normal;
    this.sub = ringLettering(30);
    this.view.addChild(this.title, this.sub, this.hint.view);
    this.title.visible = false;
    this.sub.visible = false;
  }

  /** The move keeps its own bill, even if the lesson has not painted yet. */
  private carryLesson(card: Card) {
    const prior = this.reminder;
    this.reminder = card.lesson
      ? { line: card.lesson, left: LESSON_TIME }
      : null;
    if (!prior || !card.move || !card.sub || this.age >= prior.left)
      return card;
    prior.left -= this.age;
    this.reminder = prior;
    if (card.move === 'orbital') return card;
    return { ...card, sub: card.sub + '\n' + prior.line };
  }

  private holdsFloor(card: Card) {
    if (card.ink) return false;
    const prior = this.card;
    if (prior?.lesson && this.age === 0)
      return card.move !== 'special' && card.move !== 'orbital';
    if (!prior || this.age >= this.span) return false;
    return (
      prior.move === 'orbital' ||
      (prior.ink && this.age < 0.48) ||
      (card.minor && !prior.minor)
    );
  }

  /** Shows a card, replacing a minor one but never cutting off a major one. */
  show(card: Card) {
    if (this.holdsFloor(card)) return;
    const title = card.ready
      ? (this.ready ??= this.view.addChildAt(ringLettering(72), 1))
      : this.normal;
    if (this.title !== title) {
      this.title.visible = false;
      this.title = title;
    }
    this.card = this.carryLesson(card);
    this.area = null;
    this.wing = null;
    this.title.tint = card.color ?? 0xffffff;
    this.age = 0;
    this.span = card.span ?? 1.6;
  }

  /** Lines a card up to follow whatever is showing now. */
  queue(card: Card, first = false) {
    if (first) this.pending.length = 0;
    this.pending.push(card);
  }

  /** Brings on the next card in line, which need not wait for a minor one. */
  private advance(s: FuryState, dt: number) {
    if (this.age < this.span && !this.card?.minor) return;
    // Let the chicken leave before the next bill. A late combo call would be stale.
    if (s.phase === 'wave' && s.meter.special?.id === 'orbital') {
      this.age = this.span;
      return;
    }
    const next = this.pending.shift();
    if (!next) return;
    const late = this.age - this.span;
    this.show(next);
    if (late > 0 && late < dt) this.age = late;
  }

  /** Only a live instruction gets the sky during the flips and the mushroom's grin. */
  private cue(s: FuryState, portrait: boolean, dt: number, stunt: boolean) {
    if (stunt) {
      // An announcement can wait. A move that has already landed cannot.
      if (this.card?.minor || this.card?.move) this.age = this.span;
      if (s.phase === 'wave') {
        if (!this.card?.lesson) return false;
        this.span = Math.min(this.span, LESSON_TIME);
        this.age += dt;
        return this.age < this.span;
      }
    }
    return this.roll(s, portrait, dt);
  }

  /** On shallow stages the opening stunt crosses the title's entire lane. */
  private roll(s: FuryState, portrait: boolean, dt: number) {
    if (this.age === 0) this.wing = bankBill(s, this.card);
    if (this.age < this.span && this.card?.billing) {
      const beat = openingBeat(s, this.card.billing, portrait);
      if (beat === 'stunt' && !this.openingStrike) {
        this.span -= dt;
        return false;
      }
      if (beat === 'fight') this.age = this.span;
    }
    this.age += dt;
    this.advance(s, dt);
    return this.age < this.span;
  }

  /** Drifting hit labels yield this space only while there is something to read. */
  get speaking() {
    return (
      !!this.strike?.visible || this.title.visible || this.hint.view.visible
    );
  }

  /** Leave the last marks in place for the stage fade, then yield to the verdict. */
  room(s: FuryState): HitLabelRoom {
    if (this.introducing) return 'hidden';
    if (s.phase === 'clear') return this.speaking ? 'hidden' : 'boss';
    if (s.meter.special?.id === 'orbital') return 'orbital';
    if (s.phase === 'boss') return this.speaking ? 'wings' : 'boss';
    return this.speaking ? 'below' : 'wave';
  }

  /** Opening names yield the floor at the first injury or interruption. */
  get introducing() {
    return this.age < this.span && this.card?.billing !== undefined;
  }

  private subtitleShare(height: number) {
    if (!this.sub.text.includes('\n')) return 0.32;
    if (this.introducing || this.reminder) return 0.47;
    return height < 60 && this.card?.move === 'special' ? 0.56 : 0.32;
  }

  private get openingStrike() {
    return !!this.card?.ink && this.introducing && this.age < 0.48;
  }

  /** The challenge hits before the first leap. Leave the closing hit bare until recoil. */
  private stamped(layout: Layout, sky: Layout['sky']['bout'], ink: Texture) {
    const opening = this.openingStrike;
    const age = this.age - (opening ? 0 : KNOCKOUT_CUES.verdict);
    if (age < 0) return;
    const mark = (this.strike ??= this.view.addChild(new Sprite(ink)));
    mark.texture = ink;
    mark.label = opening ? 'challenge' : 'yeeted';
    mark.anchor.set(0.5);
    mark.visible = true;
    const width = sky.right - sky.left;
    const room = sky.bottom - sky.top;
    const sub = opening ? 0 : Math.min(42 * layout.ui, room * 0.29);
    const size = Math.min((opening ? 92 : 122) * layout.ui, room - sub);
    const scale = Math.min(size / ink.height, width / ink.width);
    const tall = this.wing ? Math.min(size / ink.height, scale * 1.32) : scale;
    const arrive = 1 - ease.outCubic(age / 0.14);
    const squash = Math.max(0, 1 - Math.abs(age - 0.095) * 12);
    const until = opening ? 0.48 : this.span;
    const fade = ease.smoothstep((until - this.age) / 0.1);
    const x = (sky.left + sky.right) / 2;
    const y = sky.top + (room - sub) / 2;
    mark.alpha = fade;
    mark.position.set(
      x - (this.wing === 'left' ? -1 : 1) * 0.11 * width * arrive,
      y,
    );
    mark.rotation = -0.16 * arrive + squash * 0.033;
    mark.scale.set(
      scale * (0.94 - 0.46 * arrive + squash * 0.06),
      tall * (0.97 - 0.23 * arrive - squash * 0.21),
    );
    if (!sub) return;
    this.wrap(sky, layout.ui);
    this.sub.visible = true;
    this.sub.alpha = fade * ease.smoothstep(age / 0.06);
    fitWord(
      this.sub,
      x,
      y + (size + sub) * 0.5,
      width,
      sub,
      layout.board.density,
    );
  }

  private wrap(area: Layout['sky']['bout'], ui: number) {
    if (this.area === area || !this.card) return;
    const width = (area.right - area.left) / ui;
    const sub = this.card.sub ?? '';
    const height = (area.bottom - area.top) / ui;
    const low = height < 60 && !this.introducing;
    // A long joke reads larger if the title gives it the second line of the low rail.
    const compact =
      low && this.card.move === 'special' && sub.length * height > 10 * width;
    this.title.text =
      this.card.billing || compact
        ? this.card.title
        : splitCallout(this.card.title, width / 10);
    const columns = width / (this.wing ? 9 : 7);
    this.sub.text = low && !compact ? sub : splitCallout(sub, columns);
    this.area = area;
  }

  private broadcastBand(s: FuryState, sky: Layout['sky']) {
    if (s.phase !== 'boss') return sky.orbit;
    if (this.room(s) !== 'orbital') return sky.orbitBout;
    return this.wing ? sky.orbitBank : sky.orbitLive;
  }

  /** One line changes at impact so the barrel can hang above even a full hat stack. */
  private broadcast(layout: Layout, s: FuryState, card: Card) {
    const band = this.broadcastBand(s, layout.sky);
    const { density } = layout.board;
    const quip = this.age >= FORECAST.split * SPECIAL_TICKS.orbital * STEP;
    const { title, sub, reminder } = this;
    const x = (band.left + band.right) * 0.5;
    const y = (band.top + band.bottom) * 0.5;
    const width = band.right - band.left;
    const height = band.bottom - band.top;
    title.text = quip ? (card.sub ?? '') : card.title;
    title.rotation = 0;
    title.alpha = ease.linear((this.span - this.age) / 0.115);
    fitWord(title, x, y, width, height, density);
    sub.visible = false;
    if (!reminder || s.phase === 'boss' || this.age >= reminder.left) return;
    sub.text = reminder.line;
    sub.visible = true;
    sub.alpha = 1;
    const depth = Math.min(17 * layout.ui, 20 * layout.zoom);
    fitWord(sub, x, band.bottom + depth / 2, width, depth, density);
  }

  private shouldStamp(live: boolean) {
    return live && (!this.card?.billing || this.openingStrike);
  }

  /** Fit the whole stroke, including the tilted corners at the top of the slam. */
  update(s: FuryState, layout: Layout, dt: number, stunt = false) {
    const live = this.cue(s, layout.portrait, dt, stunt);
    if (this.strike) this.strike.visible = false;
    this.title.visible = live;
    this.sub.visible = live && !!this.card?.sub;
    this.hint.view.visible = !live && s.tutorial && this.hint.teach(s);
    if (!live && !this.hint.view.visible) return;
    if (live && this.card?.move === 'orbital')
      return this.broadcast(layout, s, this.card);
    const { ui } = layout;
    const sky = headlineArea(s, layout, this.introducing, this.wing);
    if (this.card?.ink && this.shouldStamp(live)) {
      this.title.visible = false;
      this.sub.visible = false;
      this.stamped(layout, sky, this.card.ink);
      return;
    }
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
    this.typeset(layout, sky);
  }

  private typeset(layout: Layout, sky: Layout['sky']['bout']) {
    const { ui } = layout;
    const { density } = layout.board;
    const x = (sky.left + sky.right) / 2;
    const width = sky.right - sky.left;
    const room = sky.bottom - sky.top;
    const withSub = this.sub.visible;
    const headline = this.card?.minor ? 53 : 81;
    const rise = Math.max(0, 1 - this.age / 0.16);
    const squash = Math.max(0, 1 - Math.abs(this.age - 0.11) * 13);
    const share = this.subtitleShare(room / ui);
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
