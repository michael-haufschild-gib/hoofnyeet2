import { Container, Graphics, type Sprite } from 'pixi.js';
import { boardLine } from './sign';

const SLOGANS = [
  'HI MOM',
  'KICK ME',
  'OW',
  'MORE',
  'WHY',
  '10/10',
  'GLUE!',
  'BOO',
  'YEET',
  'NEIGH',
  'HELP',
  'FREE\nHUGS',
  'NOT ME',
  'I PAID\nFOR THIS',
  'I AM\nBRENDA',
  'SEAT\nTAKEN',
  'IS THIS\nGOLF?',
  'REFUND',
];
const CREAM = 0xfff3d6;
const INK = 0x1c0a14;

function hash(n: number) {
  const x = Math.sin(n * 91.7 + 47.3) * 24634.6345;
  return x - Math.floor(x);
}

/** True for the one fan in four or so who brought a sign. */
export function bringsSign(cell: number) {
  return hash(cell) < 0.24;
}

interface Placard {
  view: Container;
  board: Graphics;
  words: ReturnType<typeof boardLine>;
  /** True once its fan has held it up this frame. */
  fresh: boolean;
}

/** The signs some of the crowd hold up, which get as bloody as they do. */
export class Placards {
  readonly view = new Container();
  private readonly held = new Map<number, Placard>();
  private readonly spare: Placard[] = [];

  private make(): Placard {
    const view = new Container();
    const board = new Graphics();
    const words = boardLine(20, INK, 0);
    words.style.lineHeight = 20;
    view.addChild(board, words);
    this.view.addChild(view);
    return { view, board, words, fresh: false };
  }

  private letter(placard: Placard, cell: number) {
    const words = placard.words;
    words.text = SLOGANS[Math.floor(hash(cell + 0.5) * SLOGANS.length)] ?? 'OW';
    const wide = words.width + 18;
    const tall = words.height + 12;
    words.y = -34 - tall / 2;
    placard.board
      .clear()
      .rect(-3, -34, 6, 40)
      .fill(0x6b4a34)
      .roundRect(-wide / 2, -34 - tall, wide, tall, 5)
      .fill(CREAM)
      .roundRect(-wide / 2, -34 - tall, wide, tall, 5)
      .stroke({ color: INK, width: 3 });
  }

  private take(cell: number) {
    const placard = this.spare.pop() ?? this.make();
    this.letter(placard, cell);
    this.held.set(cell, placard);
    return placard;
  }

  /** Starts a frame: every sign is down until its fan holds it up again. */
  begin() {
    for (const placard of this.held.values()) placard.fresh = false;
  }

  /** Puts a sign in the hands of the fan standing in a seat. */
  hold(cell: number, fan: Sprite) {
    const placard = this.held.get(cell) ?? this.take(cell);
    placard.fresh = true;
    placard.view.visible = true;
    placard.view.position.set(fan.x + 18, fan.y - fan.height + 14);
    placard.view.rotation = fan.rotation * 2 + (hash(cell + 3) - 0.5) * 0.3;
    placard.view.tint = fan.tint;
  }

  /** Ends a frame: signs whose fans have gone are put away for the next one. */
  end() {
    for (const [cell, placard] of this.held) {
      if (placard.fresh) continue;
      placard.view.visible = false;
      this.held.delete(cell);
      this.spare.push(placard);
    }
  }
}
