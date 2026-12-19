import { Container } from 'pixi.js';
import type { Rank } from '../../sim/types/types';
import type { Show } from '../show';
import { Appeal, GAVEL_STRIKE } from '../tribunal/appeal';
import { RoyalFlush, FLUSH_PULL } from '../tribunal/flush';

/** Each paddle has its own lettering. Even three identical tens must all be visible. */
const SCORES: Record<Rank, readonly [string, string, string, string]> = {
  S: ['10', '10', '10', 'ROYAL\nFLUSH'],
  A: ['9', '8', '9', 'GLUG'],
  B: ['6', '7', '5', 'GLUG'],
  C: ['2', '3', '1', 'BLOCKED'],
};

/** Leave the track clear by the time the perks arrive. */
const STAY = 2.16;

class Bench extends Container {
  override destroy() {
    super.destroy({ children: true, style: true });
  }
}

/** Give the judges the wings while Buttercup rears in the middle of the ring. */
export function seatJudges(show: Show, grade: Rank) {
  const [first, second, third, word] = SCORES[grade];
  // Gore can arrive after this act poses, while Pixi still has time to sort it underneath.
  const bench = new Bench({ label: 'bench', zIndex: 1 });
  const left = new Appeal(show.art, grade, first, second);
  const right = new RoyalFlush(show.art, grade, third, word);
  bench.addChild(left.view, right.view);
  let previous = 0;
  show.extras.play(STAY, bench, (k) => {
    const t = k * STAY;
    if (previous < GAVEL_STRIKE && t >= GAVEL_STRIKE) show.cues.play('gavel');
    if (previous < FLUSH_PULL && t >= FLUSH_PULL) show.cues.play('flush');
    previous = t;
    const size = Math.min(1.2, (show.stage.layout.span - 116) / 200);
    const centre = 105 + 50 * size;
    left.view.position.set(-centre, 6);
    left.view.scale.set(-size, size);
    right.view.position.set(centre, 6);
    right.view.scale.set(size);
    left.pose(t);
    right.pose(t);
  });
  show.cues.play('judges');
}
