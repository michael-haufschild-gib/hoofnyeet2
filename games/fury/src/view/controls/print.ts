import { BitmapText } from 'pixi.js';
import type { LabelFontSpec } from '../../../../../packages/render/src/index';

/** Shared glyphs for fast-changing calls, including the coin, line break and rarest receipts. */
export const FURY_LETTERS: LabelFontSpec = {
  name: 'Ringside',
  family: 'Lilita One',
  size: 68,
  stroke: { color: 0x1c0a14, width: 68 / 6 },
  shadow: 3.1,
  chars:
    'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 !?+/-.,\'●:•★&×…·–%#()’"$ÎÜÑ§À\n',
};

/** Credit, combo and callout text all draw from the level's existing pages. */
export function ringLettering(size: number) {
  return new BitmapText({
    text: '',
    style: {
      fontFamily: FURY_LETTERS.name,
      align: 'center',
      fontSize: size,
      lineHeight: size * 1.09,
      letterSpacing: size * 0.01,
      stroke: {
        color: FURY_LETTERS.stroke.color,
        width: size * 0.205,
        join: 'round',
      },
    },
    anchor: 0.5,
  });
}
