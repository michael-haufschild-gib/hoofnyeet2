import { Container, Sprite } from 'pixi.js';
import type { FuryArt } from '../art';

const SHEET = '/arcade/weather.webp';
/** A frog, a herring and a bowler hat on the weather sheet. */
const FRAMES = [
  [516, 242, 238, 236],
  [764, 276, 252, 154],
  [258, 346, 213, 131],
] as const;

interface Drop {
  sprite: Sprite;
  vy: number;
  spin: number;
}

/**
 * Biblical weather: frogs, herring and hats fall on the stand for as long as
 * it is switched on. Purely for show; it only ever hits the audience.
 */
export class Plague {
  readonly view = new Container();
  /** True while the level has this weather. */
  active = false;
  private readonly drops: Drop[] = [];
  private readonly art: FuryArt;
  private readonly roll: () => number;
  private wait = 0;
  /** Called with the world x of everything that lands. */
  onLand: (x: number) => void = () => {};

  constructor(art: FuryArt, roll: () => number) {
    this.art = art;
    this.roll = roll;
  }

  private spawn(span: number, sky: number) {
    const frame = FRAMES[Math.floor(this.roll() * FRAMES.length)] ?? FRAMES[0];
    const [x, y, w, h] = frame;
    const sprite = new Sprite(this.art.frame(SHEET, x, y, w, h));
    sprite.anchor.set(0.5);
    sprite.setSize(58, (58 * h) / w);
    sprite.position.set((this.roll() * 2 - 1) * (span + 120), -sky - 60);
    this.view.addChild(sprite);
    this.drops.push({
      sprite,
      vy: 520 + this.roll() * 380,
      spin: (this.roll() - 0.5) * 9,
    });
  }

  /** Lets the weather fall. `span` and `sky` size the visible world. */
  update(dt: number, span: number, sky: number) {
    this.wait -= dt;
    if (this.active && this.wait <= 0) {
      this.wait = 0.1 + this.roll() * 0.25;
      this.spawn(span, sky);
    }
    for (let index = this.drops.length - 1; index >= 0; index -= 1) {
      const drop = this.drops[index];
      if (!drop) continue;
      drop.sprite.y += drop.vy * dt;
      drop.sprite.rotation += drop.spin * dt;
      if (drop.sprite.y < -58) continue;
      this.onLand(drop.sprite.x);
      drop.sprite.destroy();
      this.drops.splice(index, 1);
    }
  }

  /** Stops the weather and clears the sky. */
  clear() {
    this.active = false;
    for (const drop of this.drops) drop.sprite.destroy();
    this.drops.length = 0;
  }
}
