import type { Note } from '../types/types';
import type { MutatorId } from './mutators';

interface Twist {
  id: MutatorId;
  /** Share of the grunts it applies to. */
  share: number;
  /** Changes the note; may return one more attacker to add after it. */
  apply: (note: Note, beat: number) => Note | null;
}

const TWISTS: readonly Twist[] = [
  {
    id: 'giants',
    share: 0.16,
    apply: (note) => {
      note.size = 1.6;
      note.hp += 1;
      return null;
    },
  },
  {
    id: 'tiny',
    share: 0.24,
    apply: (note) => {
      note.size = 0.72;
      note.v *= 1.2;
      note.hard = false;
      return null;
    },
  },
  {
    id: 'twins',
    share: 0.18,
    apply: (note, beat) => ({ ...note, at: note.at + beat / 2 }),
  },
  {
    id: 'ghosts',
    share: 0.18,
    apply: (note, beat) => ({
      ...note,
      at: note.at + beat * 4.5,
      actor: 'ghost',
      cloak: true,
      hard: false,
    }),
  },
];

function twistNote(
  note: Note,
  muts: readonly MutatorId[],
  beat: number,
  dice: number,
) {
  let low = 0;
  for (const twist of TWISTS) {
    const high = low + twist.share;
    const hit = dice >= low && dice < high;
    if (hit && muts.includes(twist.id)) return twist.apply(note, beat);
    low = high;
  }
  return null;
}

/** Cloaks an attacker. Nobody that hard to see gets a tin hat as well. */
function hide(note: Note) {
  note.cloak = true;
  note.hard = false;
}

/** True when somebody is already due on that side within a third of a beat. */
function crowded(notes: readonly Note[], extra: Note, beat: number) {
  return notes.some(
    (other) =>
      other.side === extra.side && Math.abs(other.at - extra.at) < beat * 0.3,
  );
}

/**
 * Rewrites a composed wave for the mutators in force. Only the rank and file
 * are touched, so the shape of the wave stays the composer's.
 */
export function twistChart(
  notes: Note[],
  muts: readonly MutatorId[],
  beat: number,
  roll: () => number,
): Note[] {
  if (muts.length === 0) return notes;
  const out: Note[] = [];
  for (const note of notes) {
    out.push(note);
    if (note.kind !== 'grunt') continue;
    if (muts.includes('dark') && roll() < 0.25) hide(note);
    const extra = twistNote(note, muts, beat, roll());
    if (extra && !crowded([...notes, ...out], extra, beat)) out.push(extra);
  }
  return out;
}
