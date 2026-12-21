import type { Container } from 'pixi.js';
import type { FuryArt } from '../../art';
import { pictureOf } from '../../gear/acts';
import type { FinaleFrame, FinaleScatter } from '../end/stage';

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

/** A tank can survive in front of the actual passenger. @hot */
export function pipeCatch(f: FinaleFrame, strike: number) {
  for (let i = 0; i < 3; i++) {
    const target = f.aim(strike, i);
    if (target?.held) return target;
  }
  return undefined;
}

/** Debris starts at a borrowed body, never an empty lane or a forecast. @hot */
export function pipeBurst(
  f: FinaleFrame,
  scatter: FinaleScatter,
  strike: number,
  t: number,
  radius: number,
  size = 1,
) {
  const hit = pipeCatch(f, strike);
  scatter.fly(hit ? t : -1, hit?.x ?? 0, hit?.y ?? 0, radius, size);
}
