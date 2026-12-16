import { Container, Graphics, Sprite, type Texture } from 'pixi.js';

/** Kills on a side between one new blot on its pad and the next. */
const EVERY = 3;
/** Most blots a pad ends a level wearing. */
const MOST = 8;
/** How much of a blot shows: the button has to stay a button. */
const FAINT = 0.36;

/** Where a pad sits on the screen. */
export interface PadBox {
  x: number;
  y: number;
  w: number;
  h: number;
  ui: number;
}

interface Blot {
  sprite: Sprite;
  u: number;
  v: number;
  size: number;
}

/**
 * What a level leaves on a button: blots that build up under the thumb, one
 * every few kills, hosed off for the next level. They lie under the timing
 * cue and never over it.
 */
export class PadStains {
  readonly view = new Container();
  private readonly cut = new Graphics();
  private readonly texture: Texture;
  private readonly roll: () => number;
  private readonly blots: Blot[] = [];
  private kills = 0;
  private laid = '';

  constructor(texture: Texture, roll: () => number) {
    this.texture = texture;
    this.roll = roll;
    this.view.addChild(this.cut);
    this.view.mask = this.cut;
  }

  /** Somebody has died on this side. */
  splash() {
    this.kills += 1;
    if (this.kills % EVERY !== 0 || this.blots.length >= MOST) return;
    const sprite = new Sprite(this.texture);
    sprite.anchor.set(0.5);
    sprite.rotation = this.roll() * Math.PI * 2;
    sprite.tint = 0x9c1626;
    sprite.alpha = 0;
    this.view.addChild(sprite);
    // Top or bottom of the pad, never across the word in the middle of it.
    const edge = this.roll() < 0.5 ? 0.04 : 0.74;
    this.blots.push({
      sprite,
      u: 0.08 + this.roll() * 0.84,
      v: edge + this.roll() * 0.22,
      size: 0.2 + this.roll() * 0.18,
    });
  }

  /** Hoses the pad down. */
  wash() {
    for (const blot of this.blots) blot.sprite.destroy();
    this.blots.length = 0;
    this.kills = 0;
  }

  /** Keeps every blot where it fell, whatever the pad has done since. */
  lay(box: PadBox, dt: number) {
    const key = [box.x, box.y, box.w, box.h].join(',');
    if (key !== this.laid) {
      this.laid = key;
      this.cut
        .clear()
        .roundRect(box.x, box.y, box.w, box.h, 22 * box.ui)
        .fill(0xffffff);
    }
    const wide = Math.min(box.w, box.h);
    for (const blot of this.blots) {
      const { sprite } = blot;
      sprite.position.set(box.x + blot.u * box.w, box.y + blot.v * box.h);
      sprite.width = wide * blot.size * 1.6;
      sprite.scale.y = sprite.scale.x;
      sprite.alpha = Math.min(FAINT, sprite.alpha + dt * 1.6);
    }
  }
}
