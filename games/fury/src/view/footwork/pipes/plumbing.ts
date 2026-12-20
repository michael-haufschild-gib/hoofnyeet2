import type { Container } from 'pixi.js';
import type { FuryArt } from '../../art';
import { pictureOf } from '../../gear/acts';
import type { FinaleFrame } from '../end/stage';

/** Prop pivots are measured in untrimmed 288-pixel cells. */
export function pipeCel(
  art: FuryArt,
  parent: Container,
  index: number,
  tall: number,
  label: string,
) {
  const part = parent.addChild(pictureOf(art.stuntProp('LRLLX', index), tall));
  part.label = label;
  return part;
}

/** Leave the next wind-up free while the previous throw finishes. @hot */
export function plumbingBeat(f: FinaleFrame) {
  return f.contact(0.238);
}
