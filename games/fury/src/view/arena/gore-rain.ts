import { Container, Sprite, type Texture } from 'pixi.js';
import type {
  GpuScope,
  RenderHost,
} from '../../../../../packages/render/src/index';
import type { CommonArt, FuryArt } from '../art';
import { blanch } from '../shaders/blanch';
import type { Layout } from '../stage';

/** What the code is written in, and what comes down. */
const GLYPHS: readonly CommonArt[] = [
  'carnage/brain',
  'carnage/heart',
  'carnage/tooth',
  'carnage/sausage',
  'carnage/skin',
  'sprites/bone',
  'sprites/eye',
  'sprites/teeth',
];
/** Glyphs that glow behind the head of a column before it has gone dark. */
const TRAIL = 11;
const HEAD = 0xffffff;
const CODE = 0x8dffa6;

/** What the gore rain bakes its glyphs with: the page's render host, whose level scope holds the bakes. */
export type RainHost = Pick<RenderHost, 'renderer' | 'passes' | 'scope'>;

interface Column {
  /** Screen height of the leading glyph, which is the bright one. */
  head: number;
  /** Pixels a second the glow runs down the column. */
  speed: number;
  rows: Sprite[];
}

interface Organ {
  sprite: Sprite;
  vy: number;
  spin: number;
  /** World height it lands at, so the mess has some depth. */
  floor: number;
}

/**
 * Gore rain. Behind the world, columns of organs light up and go dark the way
 * green code does in a certain film; in the world, the organs themselves come
 * down on the track. Purely for show: nothing that falls can hurt anybody.
 */
export class GoreRain {
  /** The code, in screen pixels: it goes behind the world. */
  readonly code = new Container();
  /** What lands on the track, in world units. */
  readonly view = new Container();
  /** True while the level has this weather. */
  active = false;
  /** Called with whatever lands and the world x it landed at. */
  onLand: (x: number, texture: Texture) => void = () => {};
  private readonly columns: Column[] = [];
  private readonly organs: Organ[] = [];
  private readonly art: FuryArt;
  private readonly host: RainHost;
  /** Holds the baked glyphs until dispose(). */
  private readonly scope: GpuScope;
  private readonly roll: () => number;
  /** The glyphs with their colour taken out, baked the first time it rains. */
  private pale: Texture[] = [];
  /** 0..1: how far the weather has rolled in. */
  private power = 0;
  private wait = 0;
  private cell = 30;
  private fitted = '';

  constructor(art: FuryArt, host: RainHost, roll: () => number) {
    this.art = art;
    this.host = host;
    this.scope = host.scope('level').child('gore-rain');
    this.roll = roll;
    this.code.visible = false;
  }

  private organ() {
    const name = GLYPHS[Math.floor(this.roll() * GLYPHS.length)];
    return this.art.common(name ?? 'carnage/heart');
  }

  private glyph() {
    if (this.pale.length === 0)
      this.pale = GLYPHS.map((name) =>
        blanch(this.host, this.scope, this.art.common(name)),
      );
    const index = Math.floor(this.roll() * this.pale.length);
    return this.pale[index] ?? this.art.common('carnage/heart');
  }

  /** Lays the grid of glyphs out again for a new size of screen. */
  private fit(layout: Layout) {
    const key = layout.width + 'x' + layout.height;
    if (key === this.fitted) return;
    this.fitted = key;
    for (const column of this.columns.splice(0))
      for (const row of column.rows) row.destroy();
    const unit = Math.max(1, Math.min(layout.width, layout.play) / 420);
    this.cell = 30 * unit;
    const pitch = Math.max(33 * unit, layout.width / 26);
    const rows = Math.max(3, Math.floor(layout.lane / this.cell));
    for (let x = pitch / 2; x < layout.width; x += pitch)
      this.columns.push(this.column(x, rows));
  }

  private column(x: number, count: number): Column {
    const rows: Sprite[] = [];
    for (let row = 0; row < count; row += 1) {
      const sprite = new Sprite(this.glyph());
      sprite.anchor.set(0.5);
      sprite.position.set(x, (row + 0.5) * this.cell);
      sprite.blendMode = 'add';
      sprite.visible = false;
      this.code.addChild(sprite);
      rows.push(sprite);
    }
    return {
      head: (this.roll() * 2 - 1) * count * this.cell,
      speed: (6 + this.roll() * 9) * this.cell,
      rows,
    };
  }

  /** Lights one glyph by how far behind the head of its column it is. */
  private light(sprite: Sprite, behind: number) {
    const lit = behind >= 0 && behind <= TRAIL;
    if (lit && !sprite.visible) {
      sprite.texture = this.glyph();
      const size = this.cell * 0.8;
      sprite.scale.set(size / Math.max(1, sprite.texture.height));
    }
    sprite.visible = lit;
    if (!lit) return;
    const fade = Math.pow(1 - behind / TRAIL, 1.4);
    sprite.alpha = this.power * Math.min(1, behind * 2.5) * fade;
    sprite.tint = behind < 1 ? HEAD : CODE;
  }

  private runCode(dt: number) {
    for (const column of this.columns) {
      column.head += column.speed * dt;
      const bottom = (column.rows.length + TRAIL) * this.cell;
      if (column.head > bottom) {
        column.head = -this.roll() * 9 * this.cell;
        column.speed = (6 + this.roll() * 9) * this.cell;
      }
      for (const sprite of column.rows)
        this.light(sprite, (column.head - sprite.y) / this.cell);
    }
  }

  private drop(span: number, sky: number) {
    const sprite = new Sprite(this.organ());
    sprite.anchor.set(0.5);
    const size = 28 + this.roll() * 16;
    sprite.scale.set(size / Math.max(1, sprite.texture.height));
    sprite.position.set((this.roll() * 2 - 1) * (span + 90), -sky - 50);
    this.view.addChild(sprite);
    this.organs.push({
      sprite,
      vy: 760 + this.roll() * 420,
      spin: (this.roll() - 0.5) * 12,
      floor: 2 + this.roll() * 22,
    });
  }

  private fall(dt: number) {
    for (let index = this.organs.length - 1; index >= 0; index -= 1) {
      const organ = this.organs[index];
      if (!organ) continue;
      organ.sprite.y += organ.vy * dt;
      organ.sprite.rotation += organ.spin * dt;
      if (organ.sprite.y < organ.floor) continue;
      this.onLand(organ.sprite.x, organ.sprite.texture);
      organ.sprite.destroy();
      this.organs.splice(index, 1);
    }
  }

  /** Runs the code and lets the organs fall for this frame. */
  update(dt: number, layout: Layout) {
    const target = this.active ? 1 : 0;
    this.power += (target - this.power) * Math.min(1, dt * 1.6);
    this.code.visible = this.active || this.power > 0.02;
    if (this.code.visible) {
      this.fit(layout);
      this.runCode(dt);
    }
    this.wait -= dt;
    if (this.active && this.wait <= 0) {
      this.wait = 0.2 + this.roll() * 0.28;
      this.drop(layout.span, layout.ground / layout.zoom);
    }
    this.fall(dt);
  }

  /** Stops the weather and clears what is still in the air. */
  clear() {
    this.active = false;
    for (const organ of this.organs.splice(0)) organ.sprite.destroy();
  }

  /** Frees the baked glyphs. */
  dispose() {
    this.pale = [];
    this.scope.dispose();
  }
}
