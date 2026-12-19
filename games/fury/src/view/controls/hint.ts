import { Container, Graphics, type Text } from 'pixi.js';
import type { Side } from '../../sim/types/types';
import { fitWord } from './keycap';

/** Keep each cue and its arrow together. Measuring an arrow glyph on a cold
 * fallback face can block the next kick for several frames. */
export class SideHint {
  readonly view = new Container();
  private readonly mark = new Graphics()
    .poly([-10, -5, -3, -5, -3, -10, 10, 0, -3, 10, -3, 5, -10, 5, -8, 0])
    .fill(0xfffbe0)
    .stroke({ color: 0x210e21, width: 2.7, join: 'round' })
    .poly([-6, 1, 1, 1, 6, 0, -1, 6, -1, 3, -7, 3])
    .fill(0xffaf32);
  private readonly word: Text;
  private side: Side | null = null;

  constructor(text: Text) {
    this.word = text;
    this.view.addChild(text, this.mark);
    this.view.visible = false;
  }

  /** Set both the copy and the direction, including a centred cue for either thumb. */
  set(word: string, side: Side | null) {
    this.word.text = word;
    this.side = side;
    this.mark.visible = side !== null;
  }

  /** Reserve the tip and its gap before scaling. Return the full width for the tape label. */
  fit(
    x: number,
    y: number,
    width: number,
    height: number,
    density: number,
    stretch = 1,
  ) {
    this.view.position.set(x, y);
    const { word, side, mark } = this;
    const space = side ? word.bounds.height * 0.96 : 0;
    const room = (width * word.bounds.width) / (word.bounds.width + space);
    fitWord(word, 0, 0, room, height, density, stretch);
    if (!side) return word.width;
    const scale = word.height * 0.035;
    word.x = -side * space * word.scale.x * 0.5;
    mark.scale.set(side * scale, scale * stretch);
    mark.x = side * (word.width * 0.5 + word.height * 0.06);
    word.scale.y *= stretch;
    return word.width + space * word.scale.x;
  }
}
