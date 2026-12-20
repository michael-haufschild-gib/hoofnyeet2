import { Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { DEMOLITION_GO, type demolitionResult } from '../../sim/demolition';
import { countdownDigit } from '../../sim/retry';
import { STEP } from '../../sim/tuning';
import { fitWord } from '../controls/keycap';
import { ringLettering } from '../controls/print';
import type { Layout } from '../stage';

const INK = 0x200d24;
const GOLD = 0xffcc30;
const CREAM = 0xfff7dd;
const TEAL = 0x4ffae2;
const RED = 0xff4057;
const SECOND = Math.round(1 / STEP);
type Result = ReturnType<typeof demolitionResult>;

function print(name: string, text: string, colour: number) {
  const word = ringLettering(68);
  word.label = name;
  word.text = text;
  word.tint = colour;
  return word;
}

function wings(side: number) {
  const g = new Graphics();
  g.poly([205, -26, 325, -79, 304, -26, 337, -30, 282, 22, 217, 41])
    .fill(0xee482d)
    .stroke({ color: INK, width: 11, join: 'round' })
    .poly([214, -19, 318, -70, 299, -30, 272, -21, 277, -36, 210, 1])
    .fill(GOLD)
    .poly([245, 9, 317, -22, 289, 4])
    .fill(0xff9847);
  g.scale.x = side;
  return g;
}

function plate() {
  const g = new Graphics();
  g.roundRect(-282, -83, 564, 139, 32)
    .fill(0x73253e)
    .stroke({ color: INK, width: 15 })
    .roundRect(-282, -93, 564, 136, 32)
    .fill(INK)
    .stroke({ color: INK, width: 14 })
    .roundRect(-276, -87, 552, 124, 26)
    .fill(0x39172f)
    .stroke({ color: GOLD, width: 8 })
    .roundRect(-263, -77, 526, 19, 9)
    .fill(0x603048);
  for (const side of [-1, 1]) {
    const x = side * 257;
    g.circle(x, -29, 9)
      .fill(INK)
      .circle(x, -32, 7)
      .fill(CREAM)
      .moveTo(x - 3, -29)
      .lineTo(x + 3, -35)
      .stroke({ color: 0x9a5949, width: 3 });
  }
  return g;
}

function ribbon() {
  const g = new Graphics();
  g.poly([-260, -29, 267, -29, 247, 3, 264, 31, -266, 31, -249, 0])
    .fill(GOLD)
    .stroke({ color: INK, width: 11, join: 'round' })
    .poly([-241, 18, 251, 18, 259, 29, -259, 29])
    .fill(0xff7d26)
    .poly([-250, -24, 257, -24, 252, -16, -246, -16])
    .fill(0xfff2a2);
  return g;
}

function titleStrip() {
  const face = new Container({ label: 'mash instruction' });
  const words = [
    print('mash', 'MASH', CREAM),
    print('hoof name', 'HOOF', RED),
    print('and', 'AND', CREAM),
    print('yeet name', 'YEET', TEAL),
  ];
  let x = -240;
  const widths = [117, 135, 98, 130];
  for (const [i, w] of words.entries()) {
    const span = widths[i] ?? 120;
    fitWord(w, x + span / 2, 0, span - 3, 76, 1);
    face.addChild(w);
    x += span;
  }
  face.y = -35;
  return face;
}

function dial() {
  const g = new Graphics();
  g.circle(0, 7, 89)
    .fill(0xaf292c)
    .stroke({ color: INK, width: 13 })
    .circle(0, 0, 89)
    .fill(0x471535)
    .stroke({ color: INK, width: 11 })
    .circle(0, 0, 80)
    .fill(0x2a1028)
    .stroke({ color: GOLD, width: 9 });
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    g.circle(69 * Math.sin(a), 69 * Math.cos(a), 3.7).fill(CREAM);
  }
  return g;
}

function pop(ticks: number) {
  const drop = ease.linear(ticks / 18);
  return 1 + 0.16 * (1 - drop) * Math.cos(Math.PI * 1.5 * drop);
}
const AWARD = { w: 705, h: 263, x: 0, y: 24, dialX: 0, dialY: 0, dialScale: 1 };
const STACK = {
  w: 705,
  h: 444,
  x: 0,
  y: -106,
  dialX: 0,
  dialY: 101,
  dialScale: 0.84,
};
const WIDE = {
  w: 980,
  h: 258,
  x: 127,
  y: 8,
  dialX: -361,
  dialY: 0,
  dialScale: 0.94,
};
const GO = {
  w: 258,
  h: 258,
  x: 0,
  y: 0,
  dialX: 0,
  dialY: 0,
  dialScale: 1,
};

function placement(layout: Layout, bottom: number, prize: boolean) {
  const { safe, width, board } = layout;
  const full = width - safe.left - safe.right - 12;
  const side = board.beforePause - safe.left - 8;
  const top = board.top + 5;
  const h = bottom - top;
  const shape = prize ? AWARD : side > h * 2.08 ? WIDE : STACK;
  const beside = Math.min(side / shape.w, h / shape.h);
  // If the sky is tall enough, use the whole row below Pause.
  const inset = 48;
  const below = Math.min(full / shape.w, (h - inset) / shape.h);
  const centered = below >= beside;
  const scale = Math.max(0.01, centered ? below : beside);
  const cx = safe.left + full / 2 + 6;
  const x = centered
    ? cx
    : Math.min(cx, board.beforePause - (scale * shape.w) / 2);
  return { shape, scale, x, y: top + (h + (centered ? inset : 0)) * 0.5 };
}

/** The race opens on one instruction. After impact the same tin sign becomes a trophy. */
export class ScrapMarquee {
  readonly view = new Container({ label: 'demolition marquee' });
  private readonly sign = new Container({ label: 'prize plate' });
  private readonly face = titleStrip();
  private readonly headline = print('wreck verdict', '', CREAM);
  private readonly tail = new Container({ label: 'prize ribbon' });
  private readonly line = print(
    'strip lettering',
    'AS FAST AS POSSIBLE!',
    CREAM,
  );
  private readonly clock = new Container({ label: 'starting clock' });
  private readonly digit = print('yard count', '', CREAM);
  private readonly stamp = new Container({ label: 'medal' });
  private readonly tag = print('yard record', '', GOLD);
  private shape = STACK;
  private opening?: ReturnType<typeof placement>;
  private prize?: ReturnType<typeof placement>;
  private start?: ReturnType<typeof placement>;
  private placed?: ReturnType<typeof placement>;
  private lastWord: number | null = null;
  private mode: Result = 'playing';

  constructor() {
    this.clock.addChild(dial(), this.digit);
    this.tail.addChild(ribbon(), this.line);
    fitWord(this.line, 0, -1, 456, 50, 1);
    this.tail.y = 46;
    this.stamp.addChild(
      new Graphics()
        .roundRect(-127, -25, 254, 50, 21)
        .fill(0xad1a40)
        .stroke({ color: INK, width: 9 }),
      this.tag,
    );
    this.stamp.y = -108;
    this.stamp.visible = false;
    this.sign.addChild(
      wings(-1),
      wings(1),
      plate(),
      this.face,
      this.headline,
      this.tail,
      this.stamp,
    );
    this.view.addChild(this.sign, this.clock);
  }

  /** A fixed envelope around each prop stops the sign from following moving debris. */
  fit(layout: Layout, room: Container, roof: number, lift: number) {
    const space = room.y - Math.min(240, lift + 50) * room.scale.x - 3;
    const debris = room.y - Math.min(292, lift + 64) * room.scale.x - 3;
    this.opening = placement(layout, space, false);
    this.prize = placement(layout, debris, true);
    // The first impact tilts the prop higher than its resting pose.
    const kicked = space - 15 * room.scale.x;
    const gap = Math.max(1, kicked - roof - 3);
    this.start = {
      shape: GO,
      scale: Math.min(gap, 148 * layout.ui) / GO.h,
      x: room.x,
      y: kicked - gap * 0.5,
    };
  }

  /** Bottom edge of the trophy, including its angled ribbon. */
  get ribbonBottom() {
    return this.prize ? this.prize.y + this.prize.scale * AWARD.h * 0.5 : 0;
  }

  private place(ending: boolean, go: boolean) {
    const pose = ending ? this.prize : go ? this.start : this.opening;
    if (!pose || pose === this.placed) return;
    this.placed = pose;
    const { x, y, scale, shape } = pose;
    this.shape = shape;
    this.view.position.set(x, y);
    this.view.scale.set(scale);
    this.sign.x = shape.x;
    this.clock.position.set(shape.dialX, shape.dialY);
  }

  private number(n: number) {
    this.lastWord = n;
    this.digit.text = n === 0 ? 'GO!' : String(n);
    this.digit.tint = n === 0 ? TEAL : CREAM;
    fitWord(this.digit, 0, -4, n === 0 ? 166 : 102, 130, 1);
  }

  private count(elapsed: number, reduced: boolean) {
    const left = DEMOLITION_GO - elapsed;
    const n = countdownDigit(left);
    this.clock.visible = n !== null;
    if (n === null) return;
    if (this.lastWord !== n) this.number(n);
    const since = n * SECOND - left;
    const size = reduced ? 1 : pop(since);
    this.clock.scale.set(size * this.shape.dialScale);
    this.clock.rotation = reduced
      ? 0
      : (n % 2 === 0 ? 1 : -1) * 0.1 * (1 - ease.linear(since / 20));
  }

  private change(mode: Result, score: string, joke: string) {
    this.mode = mode;
    this.face.visible = false;
    this.headline.text = mode === 'wrecked' ? 'YOU WRECKED IT!' : 'TIME UP!';
    this.headline.tint = mode === 'wrecked' ? CREAM : RED;
    fitWord(this.headline, 0, -32, 483, 86, 1);
    this.line.text = joke;
    fitWord(this.line, 0, -1, 456, 49, 1);
    this.tag.text = score;
    fitWord(this.tag, 0, -2, 220, 41, 1);
  }

  private land(at: number, ending: boolean, age: number, reduced: boolean) {
    const lift = reduced ? 1 : ease.linear(at / 18);
    this.sign.scale.set(lift * pop(reduced ? 30 : at));
    this.sign.y = this.shape.y + 12 * (1 - lift);
    this.sign.rotation = -0.038 + (reduced ? 0 : 0.09 * (1 - lift));
    const ribbonIn = reduced || !ending ? 1 : ease.linear((age - 86) / 16);
    this.tail.scale.set(ribbonIn);
    this.tail.rotation = 0.065;
    this.stamp.visible = ending && (reduced || age >= 215);
    if (this.stamp.visible) this.stamp.scale.set(reduced ? 1 : pop(age - 215));
  }

  draw(
    elapsed: number,
    reduced: boolean,
    result: Result,
    age: number,
    score: string,
    joke: string,
  ) {
    const ending = result !== 'playing';
    this.view.visible = ending || elapsed < DEMOLITION_GO + SECOND / 2;
    if (!this.view.visible) return;
    this.place(ending, elapsed >= DEMOLITION_GO);
    if (ending) {
      if (this.mode !== result || this.line.text !== joke)
        this.change(result, score, joke);
      this.clock.visible = false;
      this.sign.visible = true;
      this.land(age - 24, true, age, reduced);
      return;
    }
    this.count(elapsed, reduced);
    this.sign.visible = elapsed < DEMOLITION_GO;
    if (this.sign.visible) this.land(elapsed + 5, false, age, reduced);
  }
}
