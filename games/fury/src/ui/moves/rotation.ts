import { FOOTWORK_BILL } from '../../content/footwork';
import { FOOTWORK, type FootCode, type FootFigure } from '../../sim/footwork';
import {
  TITLE_TRACK,
  trackBeat,
  beatsPerNod,
  rollingBeat,
} from '../../sim/chart/music';
import { moveTargets } from './rehearsal';

const ACTS: readonly [FootCode, string][] = [
  ['LLRR.LL', 'HOOF twice. POWER, then SPECIAL.'],
  ['LLRR.RR', 'YEET twice. The bench hits left.'],
  ['LRRL.RR', 'Rest on 5. POWER on 6.'],
  ['LLRR.LRL', 'Box 6 · HOOF + YEET together.'],
  ['LLRR.LLR', 'POWER + SPECIAL. Lift both. SPECIAL.'],
  ['LRRL.LRL', 'Pair on 4. Rest on 5.'],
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

/** Counts a player can choose without changing the running song. */
export type PracticeCount = 'Title' | 'Song' | 'Three';

function after(source: PracticeCount, fast: boolean): PracticeCount {
  if (source === 'Title') return 'Song';
  if (source === 'Song' && fast) return 'Three';
  return 'Title';
}

/** The shared count for Watch, the score and the player's own take. */
export function practiceTempo(
  beat: number,
  source: PracticeCount,
  slow: boolean,
) {
  const title = trackBeat(TITLE_TRACK, 1);
  const fast = beatsPerNod(beat) === 2;
  const selected = !fast && source === 'Three' ? 'Song' : source;
  const song = selected === 'Title' ? title : beat;
  const chosen = selected === 'Three' ? rollingBeat(song) : song;
  return {
    beat: slow ? chosen * 2 : chosen,
    displayBeat: slow ? song * 2 : song,
    stageBeat: selected === 'Three' && !slow ? song : undefined,
    source: title === beat ? undefined : selected,
    next: after(selected, fast),
    fast,
    slow,
  };
}
