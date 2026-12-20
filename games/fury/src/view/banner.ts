import { bankedAttack, castInSky, powerLink } from './specials/bank';
import { FORECAST } from '../sim/types/special';
import { SPECIAL_TICKS } from '../sim/combat/special';
import { retryNumber } from '../sim/retry';
import { STEP } from '../sim/tuning';
import { KNOCKOUT_CUES } from '../content/finish';
import { type BitmapText, Container, Sprite, type Texture } from 'pixi.js';
import { ease } from '../../../../packages/core/src/index';
import type { FuryKeyboard } from '../keyboard';
import type { LiveFootwork } from './footwork/live';
import type { FarmDeed } from './headliners/deed';
import { ringLettering } from './controls/print';
import type { FuryState } from '../sim/types/types';
import { SideHint } from './controls/hint';
import { fitWord } from './controls/keycap';
import {
  bankBill,
  headlineArea,
  insetCall,
  callRetry,
  nextCall,
  WARNING_AT,
  LESSON_TIME,
  specialBilling,
  liftPunchline,
  wrapHeadline,
  openingBeat,
  type Card,
} from './controls/headline';
import type { HitLabelRoom, Layout } from './stage';

const SLAM_TIME = 0.16;

type Wing = keyof Layout['sky']['wings'];

/** The announcer: title cards that slam in over the middle of the playfield. */
export class Banner {
  readonly view = new Container();
  private readonly normal: BitmapText;
  private strike: Sprite | null = null;
  deed: FarmDeed | undefined;
  keyboard?: FuryKeyboard;
  performance?: LiveFootwork;
  private ready: BitmapText | null = null;
  private count: BitmapText | null = null;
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

  /** Hand off the bill without letting a missed warning resurface after a new move. */
  show(card: Card) {
    const turn = nextCall(card, this.card, this.age, this.span);
    if (turn === 'drop') return;
    if (this.pending[0]?.move === 'warning') {
      if (card.move === 'auto') return;
      this.pending.shift();
    }
    if (turn === 'follow') {
      this.span = Math.min(this.span, WARNING_AT);
      this.pending.unshift(card);
      return;
    }
    this.keepWarning(card);
    const title = card.ready
      ? (this.ready ??= this.view.addChildAt(ringLettering(72), 1))
      : this.normal;
    if (this.title !== title) {
      this.title.visible = false;
      this.title = title;
    }
    this.card = insetCall(this.carryLesson(card), this.performance?.callSlot);
    this.area = null;
    this.wing = null;
    this.title.tint = card.color ?? 0xffffff;
    this.age = 0;
    this.span = card.span ?? 1.6;
    if (this.pending[0]?.move === 'warning')
      this.span = Math.min(this.span, WARNING_AT);
  }

  // At high refresh rates the warning can be a single frame ahead of the command.
  private keepWarning(card: Card) {
    if (
      this.age < SLAM_TIME &&
      this.card?.move === 'warning' &&
      specialBilling(card)
    )
      this.pending.unshift(this.card);
  }

  /** Lines a card up to follow whatever is showing now. */
  queue(card: Card, first = false) {
    if (first) this.pending.length = 0;
    this.pending.push(card);
  }

  private nextIn(phase: FuryState['phase']) {
    const card = this.pending.shift();
    return phase === 'boss' || card?.move !== 'warning' ? card : undefined;
  }

  /** Brings on the next card in line, which need not wait for a minor one. */
  private advance(s: FuryState, dt: number) {
    if (this.age < this.span && !this.card?.minor) return;
    const act = s.meter.special ?? s.meter.guard;
    if (this.card?.minor === 'streak' && act?.footwork) this.age = this.span;
    const held = castInSky(s, this.performance?.onStage);
    if (held === 'orbital') this.age = this.span;
    if (held) return;
    const next = this.nextIn(s.phase);
    if (!next) return;
    const late = this.age - this.span;
    this.show(next);
    if (late > 0 && late < dt) this.age = late;
  }

  /** Only a live instruction gets the sky during the flips and the mushroom's grin. */
  private cue(s: FuryState, portrait: boolean, dt: number, stunt: boolean) {
    if (this.card?.ready && powerLink(s)) this.age = this.span;
    if (!stunt) return this.roll(s, portrait, dt);
    // An announcement can wait. A move that has already landed cannot.
    if (this.card?.minor || this.card?.move) this.age = this.span;
    if (s.phase !== 'wave') return this.roll(s, portrait, dt);
    if (!this.card?.lesson) return false;
    this.span = Math.min(this.span, LESSON_TIME);
    this.age += dt;
    return this.age < this.span;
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
      !!this.count?.visible ||
      !!this.strike?.visible ||
      !!this.deed?.visible ||
      this.title.visible ||
      this.hint.view.visible
    );
  }

  /** Leave the last marks in place for the stage fade, then yield to the verdict. */
  room(s: FuryState, quiet: HitLabelRoom = 'wave'): HitLabelRoom {
    if (this.introducing) return 'hidden';
    if (s.phase === 'clear') return this.speaking ? 'hidden' : 'boss';
    if (bankedAttack(s)?.id === 'orbital') return 'orbital';
    if (s.phase === 'boss') return this.speaking ? 'wings' : 'boss';
    return this.speaking && this.card?.inset !== 'inner' ? 'below' : quiet;
  }

  /** Opening names yield the floor at the first injury or interruption. */
  get introducing() {
    return this.age < this.span && this.card?.billing !== undefined;
  }

  private subtitleShare(height: number) {
    if (this.area?.singleLine && height < 45) return 0.43;
    if (this.card?.ready && height < 60) return 0.49;
    if (!this.sub.text.includes('\n')) return 0.32;
    if (this.introducing || this.reminder) return 0.47;
    const move = specialBilling(this.card) || this.card?.move === 'trick';
    return height < 60 && move ? 0.56 : 0.32;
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
    mark.visible = !this.deed?.visible;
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
    this.area = area;
    wrapHeadline(this.title, this.sub, this.card, area, ui, !!this.wing);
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

  private stampInk(live: boolean) {
    if (!live || (this.card?.billing && !this.openingStrike)) return;
    return this.card?.ink;
  }

  private countIn(s: FuryState, layout: Layout) {
    const count = retryNumber(s);
    if (count !== null && s.goTick !== undefined) {
      if (count > 0) this.age = this.span;
      this.hint.view.visible = this.title.visible = this.sub.visible = false;
      const word = (this.count ??= this.view.addChild(ringLettering(72)));
      const age = count + (s.step - s.goTick) * STEP;
      callRetry(word, layout, count, age);
      return true;
    }
    if (this.count) this.count.visible = false;
    return false;
  }

  /** Fit the whole stroke, including the tilted corners at the top of the slam. */
  update(s: FuryState, layout: Layout, dt: number, stunt = false) {
    if (this.countIn(s, layout)) return;
    const live = this.cue(s, layout.portrait, dt, stunt);
    const ink = this.stampInk(live);
    this.deed = this.deed?.pose(s, layout, this.age, ink);
    if (this.strike) this.strike.visible = false;
    this.title.visible = live;
    this.sub.visible = live && !!this.card?.sub;
    this.hint.view.visible =
      !live && s.tutorial && this.hint.teach(s, this.keyboard?.legend);
    if (!live && !this.hint.view.visible) return;
    if (live && this.card?.move === 'orbital')
      return this.broadcast(layout, s, this.card);
    const { ui } = layout;
    const sky = headlineArea(s, layout, this.introducing, this.wing, this.card);
    if (ink) {
      this.title.visible = false;
      this.sub.visible = false;
      this.stamped(layout, sky, ink);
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
    const rise = Math.max(0, 1 - this.age / SLAM_TIME);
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
    const enter =
      this.card?.move === 'warning'
        ? ease.smoothstep((this.age - 0.02) / 0.06)
        : 1;
    const alpha = Math.min(enter, (1 - this.age / this.span) * 5);
    this.title.alpha = alpha;
    if (!withSub) return;
    const y = this.title.y + (block + subtitle) * 0.5;
    fitWord(this.sub, x, y, width, subtitle, density);
    this.sub.alpha = alpha;
    if (this.card?.move === 'command')
      liftPunchline(this.title, this.sub, this.age, layout, sky);
  }
}
