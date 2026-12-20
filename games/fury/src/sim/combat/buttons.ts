import {
  CHORD_TICKS,
  FOOTWORK,
  intermediateSpecial,
  powerHolds,
  stampFootwork,
  type FootFigure,
} from '../footwork';
import {
  powerAvailable,
  powerCount,
  type FootPress,
  type FootPad,
} from '../types/footwork';
import type { SoloPress } from '../types/special';
import type { FuryState, Side } from '../types/types';
import { nextSpecial, oppositionLeft, specialReady } from './charge';
import { commandResting } from './perform';
import { fireSpecial } from './special';

type Button = FuryState['inbox'][number];

/** Both physical legs still kick on the stamped tick, including either half of LR or RP. */
export function pressedLeg(button: Button): Side | undefined {
  if (typeof button === 'number') return button;
  if (typeof button !== 'object') return;
  if (button.key === 'L') return -1;
  if (button.key === 'R') return 1;
  return undefined;
}

function pad(button: Exclude<Button, 'sUp' | 'cancel'>): FootPad {
  if (typeof button === 'object') return button.key;
  if (typeof button === 'number') return button === -1 ? 'L' : 'R';
  return button === 'P' ? 'P' : 'S';
}

function reserve(
  s: FuryState,
  untilTick: number,
  piece?: FootFigure,
): SoloPress {
  const atHit = s.tally.hits;
  const current = s.meter.special;
  if (piece && (!current || current.footwork) && oppositionLeft(s)) {
    // A recognised but unearned score must never fall through to ordinary SPECIAL.
    if (FOOTWORK.indexOf(piece) >= powerCount(s.seed, s.stop))
      return { kind: 'miss', untilTick };
    const mark = { code: piece.code, side: piece.side };
    if (commandResting(s, mark)) return { kind: 'switch', untilTick, mark };
    return { kind: 'command', atHit, untilTick, mark };
  }
  if (!powerHolds(s.footwork, s.step) && specialReady(s))
    return { kind: 'gold', atHit, untilTick };
  return { kind: 'miss', untilTick };
}

function record(s: FuryState, edge: FootPress) {
  // A partner held from before GO never entered this phrase.
  if (edge.held === 'S' && !s.footwork) return;
  const tape = (s.footwork ??= []);
  const previous = tape.at(-1);
  const joined =
    edge.held &&
    previous?.key === edge.held &&
    edge.tick - previous.tick <= CHORD_TICKS;
  // Only the immediately preceding SPECIAL can still become half of a pair.
  const pending = s.meter.solo;
  if (pending && !pending.sealed) {
    if (joined && edge.key === 'P' && edge.held === 'S') delete s.meter.solo;
    else pending.sealed = true;
  }
  return stampFootwork(tape, edge);
}

function issue(s: FuryState, button: Button, edge: FootPress) {
  const piece = record(s, edge);
  if (edge.key !== 'S' || edge.held === 'P') return;
  if (!piece && s.footwork && intermediateSpecial(s.footwork)) return;
  claim(s, button === 'S' ? s.step : s.step + CHORD_TICKS, piece);
}

function claim(s: FuryState, untilTick: number, piece?: FootFigure) {
  // A kick between two presses on the same tick may have earned the last tooth.
  const previous = s.meter.solo;
  if (
    previous &&
    (previous.kind !== 'miss' || previous.untilTick !== untilTick)
  )
    return;
  s.meter.solo = reserve(s, untilTick, piece);
}

/** Only a real S down reserves the bank. A cancel or SP releases it without payment. */
export function takeButton(s: FuryState, button: Button) {
  if (button === 'cancel') {
    delete s.meter.solo;
    delete s.footwork;
    return;
  }
  // A quick lift cannot rule out a second down in the 33 ms pairing window.
  if (button === 'sUp') return;
  if (!powerAvailable(s.stop)) {
    // No chord can claim SPECIAL on the original three-button layout.
    if (button === 'sDown' || button === 'S') claim(s, s.step);
    return;
  }
  const tick = s.step;
  const key = pad(button);
  const edge: FootPress =
    typeof button === 'object' ? { ...button, tick } : { key, tick };
  issue(s, button, edge);
}

/** An unresolved overlap can never grant a free perfect kick. */
export function soloDung(s: FuryState) {
  const press = s.meter.solo;
  return (
    press?.kind === 'gold' &&
    press.untilTick === s.step &&
    nextSpecial(s) === 'dung'
  );
}

// A thumb can start the next command during the finishing S's 33 ms pairing window.
function keepOpener(s: FuryState) {
  const tape = s.footwork;
  if (!tape) return;
  for (let i = tape.length - 1; i >= 0; i--) {
    const edge = tape[i];
    if (edge?.key !== 'S' || edge.held) continue;
    tape.splice(0, i + 1);
    break;
  }
  if (!tape.length) delete s.footwork;
}

function retirePhrase(s: FuryState, press: SoloPress) {
  // A separate P on the release tick still protects the next S.
  if (press.kind === 'miss' && s.footwork?.at(-1)?.key === 'P') return;
  if (press.kind === 'command' || press.kind === 'switch') return keepOpener(s);
  // A simultaneous hoof can begin the next phrase if the last target disappears.
  const fresh = s.footwork?.filter(
    (e) => e.tick === s.step && (e.key === 'L' || e.key === 'R'),
  );
  if (fresh?.length) s.footwork = fresh;
  else delete s.footwork;
}

/** The last legal overlap is processed before an ordinary attack or learned command releases. */
export function finishPress(s: FuryState) {
  const press = s.meter.solo;
  if (!press || press.untilTick > s.step) return;
  delete s.meter.solo;
  retirePhrase(s, press);
  if (press.kind === 'switch') {
    s.events.push({ type: 'switchTricks', ...press.mark });
    return;
  }
  if (press.kind === 'gold') fireSpecial(s, press.atHit);
  if (press.kind === 'command') fireSpecial(s, press.atHit, press.mark);
}
