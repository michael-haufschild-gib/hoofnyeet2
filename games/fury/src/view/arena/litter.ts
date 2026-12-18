import { Container, Sprite, type Texture } from 'pixi.js';

/** Most pieces kept on the track; the oldest are swept up first. */
const LIMIT = 48;
/** Seconds a piece lies there before it has faded away. */
const LIFE = 11;

interface Piece {
  sprite: Sprite;
  at: number;
  age: number;
}

/** Blends white towards a colour: 0 is clean and 1 is soaked. */
export function stained(color: number, amount: number) {
  const channel = (shift: number) => {
    const to = (color >> shift) & 255;
    return Math.round(255 + (to - 255) * amount) << shift;
  };
  return channel(16) | channel(8) | channel(0);
}

/** Things left lying on the track: bales, pancakes and piles of bones. */
export class Litter {
  readonly view = new Container();
  private readonly pieces: Piece[] = [];

  /** Leaves a picture standing on the ground at a track position. */
  drop(texture: Texture, at: number, width: number, height: number) {
    const sprite = new Sprite(texture);
    sprite.anchor.set(0.5, 1);
    sprite.setSize(width, height);
    sprite.y = 6 + ((this.pieces.length * 7) % 22);
    this.view.addChild(sprite);
    this.pieces.push({ sprite, at, age: 0 });
    if (this.pieces.length > LIMIT) this.pieces.shift()?.sprite.destroy();
    return sprite;
  }

  /** Sweeps the track. */
  clear() {
    for (const piece of this.pieces.splice(0)) piece.sprite.destroy();
  }

  /** Keeps every piece where it fell as the track rolls, and ages it. */
  update(scroll: number, dt: number) {
    for (let i = this.pieces.length - 1; i >= 0; i -= 1) {
      const piece = this.pieces[i];
      if (!piece) continue;
      piece.age += dt;
      piece.sprite.x = piece.at - scroll;
      piece.sprite.alpha = Math.min(1, (LIFE - piece.age) / 1.5);
      if (piece.age < LIFE) continue;
      piece.sprite.destroy();
      this.pieces.splice(i, 1);
    }
  }
}
