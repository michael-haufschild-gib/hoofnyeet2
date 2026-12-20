import { InputChords } from '../../../../../packages/platform/src/index';
import { FURY_CHORDS, FURY_INPUT } from '../../input';
import { FACTORY_KEYS, type KeyLayout } from '../../save/keyboard';
import {
  CHORD_TICKS,
  judgeFootwork,
  stampFootwork,
  type FootFigure,
  type FootPress,
} from '../../sim/footwork';
import {
  bossTrack,
  lapRate,
  TITLE_TRACK,
  trackBeat,
} from '../../sim/chart/music';
import { HOME_CASTS } from '../../sim/content/companies';
import { commandShow } from '../../sim/types/command';
import { STEP } from '../../sim/tuning';

type Key = FootPress['key'];
type Sign = FootFigure['notes'][number]['key'] | '-';
type Contact = string | number;

interface Box {
  readonly key: Sign;
  readonly first: number;
  readonly end: number;
}

/** An isolated take. The first mistake stays on the slip until Reset. */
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
  '-': { name: 'Rest', pads: [] },
} as const;

const HZ = Math.round(1 / STEP);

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

  /** Pointer identities and physical key codes are distinct even when they map to the same pad. */
  down(contact: Contact, key: Key, ms: number, beat: number): FootPress | null {
    if (this.held.has(contact)) return null;
    this.held.add(contact);
    const action = this.tracker.press(contact, key === 'S' ? 'sDown' : key, ms);
    const tick = pressTick(ms);
    if (typeof action === 'object' && 'held' in action)
      return { key: action.key, held: action.held, tick, beat };
    return { key, tick, beat };
  }

  /** A release closes the opportunity to make a chord, never enters a new box. */
  up(contact: Contact) {
    this.held.delete(contact);
    return this.tracker.release(contact) === 'sUp';
  }

  /** The operating system can swallow key-ups on a focus change. */
  clear() {
    this.held.clear();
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

/** Primary follows the drawn button. Wheel and secondary keep their ordinary physical assignments. */
export function practiceMouse(key: Key, press: number) {
  return press === 0 ? key : button(FURY_INPUT.mouse?.[press]);
}

/** Expand the examiner's own counts so the guide cannot silently lose a rest. */
export function moveStrip(figure: FootFigure) {
  const boxes: Box[] = [];
  let first = 0;
  for (const { key, slot } of figure.notes) {
    while (boxes.length < slot) boxes.push({ key: '-', first, end: first });
    const end = first + MOVE_CALLS[key].pads.length;
    boxes.push({ key, first, end });
    first = end;
  }
  return boxes;
}

function boxAt(start: number, tick: number, beat: number) {
  return Math.max(0, Math.floor(((tick - start + 0.5) * 2 * STEP) / beat));
}

/** A confirmed release cannot complete the S inside a paired word. */
export function finishPractice(round: PracticeTurn): PracticeTurn {
  return round.mode === 'solo' ? { ...round, mode: 'play' } : round;
}

/** Wait exactly as in a fight. POWER can still turn a provisional last SPECIAL into a chord. */
function expired(
  round: Extract<PracticeTurn, { mode: 'solo' | 'play' }>,
  tick: number,
) {
  return tick >= (round.tape.at(-1)?.tick ?? 0) + CHORD_TICKS;
}

/** A real button interrupts the example. Only the selected figure is graded, using the live matcher. */
export function practicePress(
  figure: FootFigure,
  previous: PracticeTurn,
  edge: FootPress,
): PracticeTurn {
  if (previous.mode === 'play' && previous.call.kind !== 'next')
    return previous;
  // A late POWER can share the final tick without sharing the physical chord.
  if (
    previous.mode === 'solo' &&
    expired(previous, edge.held === 'S' ? edge.tick - 1 : edge.tick)
  )
    return finishPractice(previous);
  const tape = 'tape' in previous ? [...previous.tape, edge] : [edge];
  const call = judgeFootwork(figure, tape, edge.tick);
  const slot = boxAt(tape[0]?.tick ?? edge.tick, edge.tick, edge.beat);
  return { mode: call.kind === 'complete' ? 'solo' : 'play', tape, slot, call };
}

/** The demo and the live take share the same half-beat grid. Publish only new boxes or an expired window. */
export function advancePractice(
  figure: FootFigure,
  previous: PracticeTurn,
  tick: number,
  beat: number,
): PracticeTurn {
  if (previous.mode === 'ready') return previous;
  if (previous.mode === 'watch') return showSlot(figure, previous, tick, beat);
  if (previous.mode === 'solo' && expired(previous, tick))
    return finishPractice(previous);
  if (previous.call.kind !== 'next') return previous;
  if (tick > previous.call.latest)
    return { ...previous, call: judgeFootwork(figure, previous.tape, tick) };
  const slot = boxAt(previous.tape[0]?.tick ?? tick, tick, beat);
  return slot === previous.slot ? previous : { ...previous, slot };
}

function showSlot(
  figure: FootFigure,
  previous: Extract<PracticeTurn, { mode: 'watch' }>,
  tick: number,
  beat: number,
): PracticeTurn {
  const slot = boxAt(previous.start, tick, beat);
  if (slot > (figure.notes.at(-1)?.slot ?? 0) + 1) return { mode: 'ready' };
  return slot === previous.slot ? previous : { ...previous, slot };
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
    return prefix + 'End on SPECIAL alone. Leave POWER up.';
  if (played.held && played.key === call.key)
    return (
      prefix +
      'Release ' +
      MOVE_CALLS[played.held].name +
      ' before ' +
      name +
      '.'
    );
  if (played.key === call.key && box.first !== call.index)
    return prefix + 'Press ' + MOVE_CALLS[box.key].name + ' together.';
  return (
    prefix + name + ' needed. You pressed ' + MOVE_CALLS[played.key].name + '.'
  );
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
    return part + ' too late. Tap both together.';
  return part + (call.kind === 'early' ? ' too early.' : ' too late.');
}

// A title win can be legal at 160 BPM and miss a song's transfer window.
// Include Espresso and each boss tempo until lap speed stops increasing.
function tourBeats() {
  const songs = new Set<number>();
  let previous = 0;
  for (let stop = 0; lapRate(stop) > previous; stop += HOME_CASTS.length) {
    const lap = lapRate(stop);
    for (const [index, realm] of HOME_CASTS.entries()) {
      const rate = realm.rate * lap;
      songs.add(trackBeat(realm.music, rate));
      songs.add(trackBeat(realm.music, rate * 1.1));
      songs.add(trackBeat(bossTrack(stop + index), lap));
    }
    previous = lap;
  }
  return songs;
}

function timingTip(
  figure: FootFigure,
  tape: readonly FootPress[],
  first: FootPress,
  ending: string,
) {
  // The last lead-in decides which song the longer phrases follow.
  const lead = figure.notes.at(-2)?.slot;
  let box = 1;
  let drift = 0;
  let index = 0;
  for (const { slot, key } of figure.notes) {
    const press = tape[index];
    index += key.length;
    if (!press) continue;
    const step = slot * (first.beat / (2 * STEP));
    const gap =
      press.tick - first.tick - (figure.beginner ? Math.round(step) : step);
    if (figure.beginner ? Math.abs(gap) < Math.abs(drift) : slot !== lead)
      continue;
    box = slot + 1;
    drift = gap;
  }
  const when = drift < 0 ? ' later' : ' earlier';
  return 'Nailed it! Tap box ' + box + when + ending;
}

function victorySlip(
  figure: FootFigure,
  tape: readonly FootPress[],
  stageBeat?: number,
) {
  const first = tape[0];
  const last = tape.at(-1);
  const local = stageBeat !== undefined;
  if (!first || !last || (!local && first.beat !== trackBeat(TITLE_TRACK, 1)))
    return 'Nailed it! Your move, both feet and all.';
  // Only the first stamp sets tempo. Replay the release on a private tape.
  const lead = tape.slice(0, -1);
  const ending = local ? ' for this song.' : ' for more songs.';
  const songs = local ? [stageBeat] : tourBeats();
  for (const beat of songs) {
    lead[0] = { ...first, beat };
    if (stampFootwork(lead, last)?.code !== figure.code)
      return timingTip(figure, tape, first, ending);
    lead.pop();
  }
  return local
    ? 'Nailed it! Three boxes per two beats.'
    : 'Nailed it! Same rhythm, any song.';
}

/** Use the visible box count for corrections, including the second half of a chord. */
export function practicePrompt(
  figure: FootFigure,
  round: PracticeTurn,
  stageBeat?: number,
) {
  if (round.mode === 'ready')
    return 'Follow the arrows. Tap stacked pairs together.';
  if (round.mode === 'watch') {
    const box = moveStrip(figure)[round.slot];
    return box
      ? 'Box ' + (round.slot + 1) + ' · ' + MOVE_CALLS[box.key].name
      : 'Your turn. Start on box 1.';
  }
  if (round.mode === 'solo') return 'Release SPECIAL.';
  if (round.call.kind === 'complete')
    return victorySlip(figure, round.tape, stageBeat);
  const strip = moveStrip(figure);
  const index = strip.findIndex((box) => round.call.index < box.end);
  const box = strip[index];
  if (!box) throw new Error('Practice cue missing');
  return correction(round, box, index + 1);
}

/** Only a real take graded complete can present a performance, including in slow practice. */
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
