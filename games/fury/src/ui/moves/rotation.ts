import { FOOTWORK_BILL } from '../../content/footwork';
import { FOOTWORK, type FootCode, type FootFigure } from '../../sim/footwork';
import { moveTargets } from './rehearsal';

const ACTS: readonly [FootCode, string][] = [
  ['LLRR.LL', 'HOOF twice. POWER, then SPECIAL.'],
  ['LLRR.RR', 'YEET twice. The bench hits left.'],
  ['LRRL.RR', 'POWER on 5. YEET, then SPECIAL.'],
  ['LLRR.LRL', 'Box 5 · HOOF + YEET together.'],
  ['LLRR.LLR', 'POWER + SPECIAL. Lift both. SPECIAL.'],
  ['LRRL.LRL', 'Pair on 4. POWER on 5.'],
];

/** Act numbers mark a place in the loop. Players can join from any page without a record of prior wins. */
export function practiceStep(figure: FootFigure, earned: number) {
  const printed = FOOTWORK.slice(0, earned);
  const acts = ACTS.filter(([code]) =>
    printed.some((move) => move.code === code),
  );
  const index = acts.findIndex(([code]) => code === figure.code);
  const act = acts[index];
  if (!act) return null;
  const next = acts[(index + 1) % acts.length];
  const at = printed.findIndex(({ code }) => code === next?.[0]);
  if (!next || at < 0) throw new Error('Next act missing from the book');
  const more = acts.length > 1;
  const place = more ? 'Act ' + (index + 1) + '/' + acts.length + ' · ' : '';
  return {
    invite: more ? place + 'Nail one in Practice. Try the next.' : act[1],
    more,
    cue: place + act[1],
    targets: moveTargets(figure),
    next: at,
    label: 'Next ' + String(at + 1).padStart(2, '0'),
    name: FOOTWORK_BILL[next[0]].name,
  };
}
