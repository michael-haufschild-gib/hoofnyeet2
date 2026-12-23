import { Container, Graphics, Text } from 'pixi.js';
import { rampage } from '../../sim/combat/slay';
import { specialCost } from '../../sim/types/special';
import { STRIKE } from '../../sim/tuning';
import { FACTORY_KEYS } from '../../save/keyboard';
import type { FuryKeyboard } from '../../keyboard';
import type { FuryState, Side } from '../../sim/types/types';
import { fitWord } from './keycap';
import { DISPLAY_FONT } from '../popups';

function hintText() {
  const size = 34;
  const text = new Text({
    text: '',
    style: {
      fontFamily: DISPLAY_FONT,
      fontSize: size,
      fill: 0xffffff,
      align: 'center',
      stroke: { color: 0x1c0a14, width: size / 6, join: 'round' },
      dropShadow: { color: 0x000000, alpha: 0.5, blur: 0, distance: 6 },
      padding: 10,
    },
  });
  text.anchor.set(0.5);
  return text;
}

function waiting(s: FuryState) {
  let side: Side | null = null;
  for (const e of s.enemies) {
    if (!e.wait || e.d > STRIKE + 4) continue;
    if (side && side !== e.side) return 'both';
    side = e.side;
  }
  return side;
}

type Legend = FuryKeyboard['legend'];

function cap(keys: Legend, pad: 'L' | 'R' | 'S') {
  if (!('mouse' in keys)) return keys[pad].short;
  const first = keys[pad][0];
  return first?.code === 'Space' ? 'SPACE' : (first?.label ?? '');
}

function tip(keys: Legend, pad: 'L' | 'R' | 'S') {
  return keys === FACTORY_KEYS ? '' : ' · ' + cap(keys, pad);
}

function choice(keys: Legend) {
  return keys === FACTORY_KEYS
    ? 'EITHER SIDE'
    : cap(keys, 'L') + ' OR ' + cap(keys, 'R');
}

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

  constructor(text: Text = hintText()) {
    this.word = text;
    this.view.addChild(text, this.mark);
    this.view.visible = false;
  }

  /** Offer either hoof together, then point to the survivor the player left behind. */
  teach(s: FuryState, keys: Legend = FACTORY_KEYS, covered = false) {
    if (s.stop || s.wave) {
      this.retire();
      return false;
    }
    if (
      covered ||
      !s.tutorial ||
      s.phase !== 'wave' ||
      s.meter.armed ||
      rampage(s)
    )
      return false;
    if (s.tutorial === 'hints' && s.tally.hits < 2)
      return this.set(
        'HOOF LEFT' + tip(keys, 'L') + '\nYEET RIGHT' + tip(keys, 'R'),
        null,
      );
    const target = waiting(s);
    if (target === 'both') return this.set(choice(keys) + '\nOR BOTH!', null);
    if (target === -1) return this.set('KICK LEFT' + tip(keys, 'L'), -1);
    if (target === 1) return this.set('KICK RIGHT' + tip(keys, 'R'), 1);
    if (s.tally.hits === 2)
      return this.set(
        specialCost(s.stop) + ' HITS = SPECIAL' + tip(keys, 'S'),
        null,
      );
    return false;
  }

  /** Update copy and arrow together. A neutral cue needs the full width. */
  set(word: string, side: Side | null) {
    this.word.text = word;
    this.side = side;
    this.mark.visible = side !== null;
    return true;
  }

  /** A pause between kicks can reuse the label. A finished lesson or bout no longer needs it. */
  retire() {
    if (!this.word.text) return;
    this.word.unload();
    this.word.text = '';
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
