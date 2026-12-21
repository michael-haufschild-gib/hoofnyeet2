import {
  ControllerMirrors,
  InputChords,
} from '../../../../../packages/platform/src/index';
import { FURY_CHORDS, FURY_INPUT } from '../../input';
import {
  FACTORY_KEYS,
  type KeyLayout,
  type MouseBinding,
} from '../../save/keyboard';
import {
  CHORD_TICKS,
  judgeFootwork,
  type FootFigure,
  type FootPress,
} from '../../sim/footwork';
import { commandShow } from '../../sim/types/command';
import { STEP } from '../../sim/tuning';

type Key = FootPress['key'];
type Sign = FootFigure['notes'][number]['key'];
type PracticePress = FootPress & { readonly interrupted?: true };
type Contact = string | number;

interface Box {
  readonly key: Sign;
  readonly first: number;
  readonly end: number;
}

/** Keep the receipt until the next take starts on its own first box. */
export type PracticeTurn =
  | { readonly mode: 'ready' }
  | { readonly mode: 'watch'; readonly start: number; readonly slot: number }
  | {
      readonly mode: 'play' | 'solo';
      readonly tape: readonly FootPress[];
      readonly slot: number;
      readonly call: ReturnType<typeof judgeFootwork>;
    };

/** Each paired column lists its left thumb above its right, in either contact order. */
export const MOVE_CALLS = {
  L: { arrow: '←', name: 'HOOF', pads: ['L'] },
  P: { arrow: '↓', name: 'POWER', pads: ['P'] },
  S: { arrow: '↑', name: 'SPECIAL', pads: ['S'] },
  R: { arrow: '→', name: 'YEET', pads: ['R'] },
  LR: { name: 'HOOF + YEET', pads: ['L', 'R'] },
  RP: { name: 'YEET + POWER', pads: ['P', 'R'] },
  SP: { name: 'SPECIAL + POWER', pads: ['P', 'S'] },
} as const;

const HZ = Math.round(1 / STEP);

/** A provisional SPECIAL still needs its clock. A settled result survives disconnection. */
export function practicePending(round: PracticeTurn) {
  return (
    round.mode === 'solo' ||
    round.mode === 'watch' ||
    (round.mode === 'play' && round.call.kind === 'next')
  );
}

/** A draw can only close a chord once the Runner would have finished its last tick. */
export function practiceTick(ms: number) {
  return Math.floor((ms / 1000) * HZ);
}

// InputQueue assigns a down to the next tick, with room for conversion
// noise at an exact boundary even on a long-lived page.
function pressTick(ms: number) {
  const stamp = ms / 1000;
  const roundoff = 4 * Number.EPSILON * Math.max(1, Math.abs(stamp));
  return Math.ceil((stamp - roundoff) * HZ);
}

/** Physical overlaps use the platform's real pairing rules. Every take is isolated from the battle. */
export class PracticeFingers {
  private readonly held = new Set<Contact>();
  private readonly tracker = new InputChords(FURY_CHORDS);
  private readonly mirrors = new ControllerMirrors<Key>();

  /** Pointer identities and physical key codes are distinct even when they map to the same pad. */
  down(
    contact: Contact,
    key: Key,
    ms: number,
    source?: 'key' | 'pad',
  ): PracticePress | null {
    if (this.held.has(contact)) return null;
    this.held.add(contact);
    if (source && this.mirrors.mirrored(source, key, ms)) return null;
    const interrupted = this.tracker.interruption(ms);
    const action = this.tracker.press(contact, key === 'S' ? 'sDown' : key, ms);
    const tick = pressTick(ms);
    if (interrupted) return { key, tick, interrupted: true };
    if (typeof action === 'object' && 'held' in action)
      return { key: action.key, held: action.held, tick };
    return { key, tick };
  }

  /** Older fingers still need to lift, but only this one can start a new pair. */
  restart(contact: Contact, key: Key, ms: number) {
    this.tracker.clear();
    this.tracker.press(contact, key === 'S' ? 'sDown' : key, ms);
  }

  /** A lift allows a fresh down and keeps the short pairing window open. */
  up(contact: Contact) {
    this.held.delete(contact);
    return this.tracker.release(contact) === 'sUp';
  }

  /** A cancelled pointer from an older take must not reset the new pair. */
  cancel(contact: Contact) {
    this.held.delete(contact);
    return this.tracker.release(contact, true) === 'cancel';
  }

  /** The operating system can swallow key-ups on a focus change. */
  clear() {
    this.held.clear();
    this.mirrors.clear();
    this.tracker.clear();
  }
}

function button(action: unknown) {
  if (action === 'sDown') return 'S';
  return action === 'L' || action === 'P' || action === 'S' || action === 'R'
    ? action
    : null;
}

/** Practice and combat read the same physical codes and solo SPECIAL edges. */
export function practiceKey(code: string, keys = FURY_INPUT.keys) {
  return button(keys?.[code]);
}

/** Primary follows a drawn pad. Everywhere else use the live mouse assignments. */
export function practiceMouse(
  key: Key | null,
  press: MouseBinding,
  mouse = FURY_INPUT.mouse,
) {
  return press === 0 && key ? key : button(mouse?.[press]);
}

/** One box per press or pair. The tape retains both individual downs. */
export function moveStrip(figure: FootFigure) {
  const boxes: Box[] = [];
  let first = 0;
  for (const { key } of figure.notes) {
    const end = first + MOVE_CALLS[key].pads.length;
    boxes.push({ key, first, end });
    first = end;
  }
  return boxes;
}

function currentBox(figure: FootFigure, index: number) {
  for (const { key, slot } of figure.notes) {
    if (index < key.length) return slot;
    index -= key.length;
  }
  return figure.notes.length;
}

// A paired POWER stamped on the last possible tick still belongs to the preceding SPECIAL.
function beforeDown(
  figure: FootFigure,
  previous: PracticeTurn,
  edge: PracticePress,
): PracticeTurn {
  if (previous.mode === 'solo')
    return edge.held === 'S' ? previous : { ...previous, mode: 'play' };
  if (
    edge.interrupted &&
    previous.mode === 'play' &&
    previous.call.kind === 'next'
  )
    return advancePractice(figure, previous, previous.call.latest + 1);
  return advancePractice(figure, previous, edge.tick);
}

/** A fresh opener after a result starts the next take and counts immediately. */
export function practicePress(
  figure: FootFigure,
  previous: PracticeTurn,
  edge: PracticePress,
): PracticeTurn {
  const { key, tick } = edge;
  const turn = beforeDown(figure, previous, edge);
  const retry = turn.mode === 'play' && turn.call.kind !== 'next';
  if (retry && !figure.notes[0]?.key.includes(key)) return turn;
  const tape = retry
    ? [{ key, tick }]
    : 'tape' in turn
      ? [...turn.tape, edge]
      : [edge];
  const call = judgeFootwork(figure, tape, tick);
  return {
    mode: call.kind === 'complete' ? 'solo' : 'play',
    tape,
    slot: currentBox(figure, call.index),
    call,
  };
}

function showSlot(
  figure: FootFigure,
  previous: Extract<PracticeTurn, { mode: 'watch' }>,
  tick: number,
): PracticeTurn {
  const slot = Math.max(0, Math.floor((tick - previous.start) / 18));
  if (slot > figure.notes.length) return { mode: 'ready' };
  return slot === previous.slot ? previous : { ...previous, slot };
}

/** Only the example advances on its own. A player's next box follows their last down. */
export function advancePractice(
  figure: FootFigure,
  previous: PracticeTurn,
  tick: number,
): PracticeTurn {
  if (previous.mode === 'ready') return previous;
  if (previous.mode === 'watch') return showSlot(figure, previous, tick);
  if (previous.mode === 'solo') {
    const end = (previous.tape.at(-1)?.tick ?? 0) + CHORD_TICKS;
    return tick >= end ? { ...previous, mode: 'play' } : previous;
  }
  if (previous.call.kind !== 'next' || tick <= previous.call.latest)
    return previous;
  return { ...previous, call: judgeFootwork(figure, previous.tape, tick) };
}

function wrongButton(
  round: Extract<PracticeTurn, { mode: 'play' | 'solo' }>,
  box: Box,
  number: number,
  played: FootPress,
) {
  const { call, tape } = round;
  const prefix = 'Box ' + number + ' · ';
  const name = MOVE_CALLS[call.key].name;
  if (played.key === 'S' && tape[call.index + 1]?.held === 'S')
    return prefix + 'Finish on SPECIAL alone.';
  if (played.held && played.key === call.key)
    return (
      prefix + 'Separate ' + MOVE_CALLS[played.held].name + ' and ' + name + '.'
    );
  if (played.key === call.key && box.first !== call.index)
    return prefix + 'Press ' + MOVE_CALLS[box.key].name + ' together.';
  if (number === 1)
    return prefix + 'You pressed ' + MOVE_CALLS[played.key].name + '.';
  return prefix + 'Use ' + name + '.';
}

function correction(
  round: Extract<PracticeTurn, { mode: 'play' | 'solo' }>,
  box: Box,
  number: number,
) {
  const { call, tape } = round;
  const name = MOVE_CALLS[call.key].name;
  const part = 'Box ' + number + ' · ' + name;
  if (call.kind === 'next')
    return box.first === call.index ? part : 'Together · add ' + name + ' now';
  const played = tape[call.index];
  if (call.kind === 'wrong' && played)
    return wrongButton(round, box, number, played);
  if (call.kind === 'late' && box.first !== call.index)
    return 'Box ' + number + ' too late. Tap both together.';
  return part + ' too late.';
}

/** Use the visible box count for corrections, including the second half of a chord. */
export function practicePrompt(figure: FootFigure, round: PracticeTurn) {
  if (round.mode === 'ready')
    return 'Follow the arrows. Tap stacked pairs together.';
  if (round.mode === 'watch') {
    const box = moveStrip(figure)[round.slot];
    return box
      ? 'Box ' + (round.slot + 1) + ' · ' + MOVE_CALLS[box.key].name
      : 'Your turn. Start on box 1.';
  }
  if (round.mode === 'solo') return 'SPECIAL';
  if (round.call.kind === 'complete') return 'Nailed it!';
  const strip = moveStrip(figure);
  const index = strip.findIndex((box) => round.call.index < box.end);
  const box = strip[index];
  if (!box) throw new Error('Practice cue missing');
  return correction(round, box, index + 1);
}

/** Only a real take graded complete can present a performance, in either direction. */
export function earnedSide(figure: FootFigure, round: PracticeTurn) {
  return round.mode === 'play' && round.call.kind === 'complete'
    ? figure.side
    : null;
}

/** Button names on a phone, arrows or the player's first key on a physical keyboard. */
export function actionSymbol(pad: Key, layout: KeyLayout | 'touch') {
  if (layout === 'touch') return MOVE_CALLS[pad].name;
  const first = layout[pad][0];
  if (!first || layout === FACTORY_KEYS) return MOVE_CALLS[pad].arrow;
  return first.code === 'Space' ? '␣' : first.label;
}

/** What fingers actually did, preserving the order in which a pair landed. */
export function pressedSigns(
  round: PracticeTurn,
  first: number,
  end: number,
  layout: KeyLayout | 'touch' = FACTORY_KEYS,
) {
  if (!('tape' in round)) return '';
  if (
    end === first + 1 &&
    round.call.index === first &&
    round.tape[end]?.held === 'S'
  )
    end++;
  let printed = '';
  for (let i = first; i < end; i++) {
    const press = round.tape[i];
    if (!press) continue;
    if (printed && layout === 'touch') printed += '\n';
    printed += actionSymbol(press.key, layout);
  }
  return printed;
}

function hitLane(side: -1 | 0 | 1, figure: FootFigure) {
  if (side === 0) return 'either';
  return side === figure.side ? 'left' : 'right';
}

/** Summarise reach separately from the input arrows. Read the actual strike order aloud. */
export function moveTargets(figure: FootFigure) {
  const { limit, strikes } = commandShow(figure.code);
  const targets = { left: 0, right: 0, either: 0 };
  const words: string[] = [];
  for (const { side, count } of strikes) {
    if (count === 'all')
      return {
        label: 'All in reach · BOTH',
        spoken: 'All reachable targets on both sides',
      };
    const lane = hitLane(side, figure);
    targets[lane] += count;
    words.push(count + ' ' + (lane === 'either' ? 'from either side' : lane));
  }
  const sides = Object.entries(targets).filter(([, count]) => count > 0);
  const totals = sides.map(([lane, count]) => count + ' ' + lane);
  const cap = 'Up to ' + limit + ' targets';
  return {
    label: 'Up to ' + totals.join(' · '),
    spoken:
      sides.length === 1 && !targets.either
        ? cap + (targets.left ? ' on the left' : ' on the right')
        : cap + '. ' + words.join(', ') + '.',
  };
}
