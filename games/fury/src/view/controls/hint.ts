import { Container, Graphics, type Text } from 'pixi.js';
import type { Side } from '../../sim/types/types';
import { fitWord } from './keycap';

/** Keep each cue and its arrow together. The font lacks the triangles. Measuring
 * them on a cold fallback face can block the next kick for several frames. */
export class SideHint {
  readonly view = new Container();
  private readonly mark = new Graphics()
    .poly([-8, -10, 9, 0, -8, 10])
    .fill(0xffffff)
    .stroke({ color: 0x210e21, width: 3.4, join: 'round' });
  private readonly word: Text;
  private side: Side | null = null;

  constructor(text: Text) {
    this.word = text;
    this.mark.tint = text.tint;
    this.view.addChild(text, this.mark);
    this.view.visible = false;
  }

  /** Set both the copy and the direction, including a centred cue for either thumb. */
  set(word: string, side: Side | null) {
    this.word.text = word;
    this.side = side;
    this.mark.visible = side !== null;
  }

  /** Reserve the tip and its gap before scaling the whole cue to the key. */
  fit(x: number, y: number, width: number, height: number, density: number) {
    this.view.position.set(x, y);
    const { word, side, mark } = this;
    const space = side ? word.bounds.height * 0.85 : 0;
    const room = (width * word.bounds.width) / (word.bounds.width + space);
    fitWord(word, 0, 0, room, height, density);
    if (!side) return;
    const scale = word.height * 0.031;
    word.x = -side * space * word.scale.x * 0.5;
    mark.scale.set(side * scale, scale);
    mark.x = side * (word.width * 0.5 + word.height * 0.08);
  }
}
