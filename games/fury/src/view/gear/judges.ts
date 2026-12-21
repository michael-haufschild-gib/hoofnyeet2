import { Container } from 'pixi.js';
import { overtimeVerdict, rankVerdict } from '../../content/quips';
import { overtime } from '../../sim/content/realms';
import { FOOTWORK } from '../../sim/footwork';
import { perkTray } from '../../sim/gear/loot';
import type { FuryState, Rank } from '../../sim/types/types';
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

// Rotate the spotlight among this fight's scoring acts, never the previous level's receipts.
function featuredPage(s: FuryState) {
  const bill = s.meter.scored;
  if (!bill?.length) return 0;
  const code = bill[s.stop % bill.length];
  return FOOTWORK.findIndex((move) => move.code === code) + 1;
}

/** The grade is paid before the shop opens. Check the actual next tray, not the empty offer. */
export function courtCall(s: FuryState, grade: Rank) {
  const late = overtime(s.route, s.stop);
  const bank = Math.floor(s.tally.coins / 10000) * 10000;
  if (late && bank > s.checkpoint.tally.coins && perkTray(s, 0).length === 0)
    return { verdict: bank / 1000 + 'K COIN CLUB!', rich: true };
  const personal =
    late && (grade === 'A' || grade === 'B')
      ? overtimeVerdict(s, featuredPage(s))
      : undefined;
  return { verdict: personal ?? rankVerdict(s, grade), rich: false };
}

class Bench extends Container {
  override destroy() {
    super.destroy({ children: true, style: true });
  }
}

/** Give the judges the wings while Buttercup rears in the middle of the ring. */
export function seatJudges(show: Show, grade: Rank, rich = false) {
  const [first, second, third, word] = SCORES[grade];
  // Gore can arrive after this act poses, while Pixi still has time to sort it underneath.
  const bench = new Bench({ label: 'bench', zIndex: 1 });
  const left = new Appeal(show.art, grade, first, second);
  const dirty = rich && (grade === 'A' || grade === 'B');
  const right = new RoyalFlush(show.art, grade, third, word, dirty);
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
    const splash = right.pose(t);
    left.pose(t, show.cast?.motion === 'reduced' ? 0 : splash);
  });
  show.cues.play('judges');
}
