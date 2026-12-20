import type { Container } from 'pixi.js';
import type { FuryArt } from '../../art';
import { pictureOf } from '../../gear/acts';
import type { FinaleFrame } from '../end/stage';

/** Dinner props are centred in individual square cells, with hinges measured in painting pixels. */
export function dinnerCel(
  art: FuryArt,
  parent: Container,
  cell: number,
  tall: number,
  label: string,
) {
  const part = parent.addChild(pictureOf(art.stuntProp('LRXLL', cell), tall));
  part.label = label;
  return part;
}

/** Keep the recovery on the previous contact until the new wind-up begins. @hot */
export function kitchenBeat(f: FinaleFrame) {
  return f.contact(0.225);
}
