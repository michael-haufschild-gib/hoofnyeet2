type Contact = string | number;

/** Physical pairs use the actions declared in the map, in either authored order. */
export interface ActionChords<A> {
  readonly gapMs: number;
  readonly pairs: readonly (readonly [held: A, next: A, together: A])[];
  /** A release is reported only after the last physical source of this action lifts. */
  readonly release: readonly (readonly [down: A, up: A])[];
  readonly cancel: A;
}

/** Shared by live input and rehearsal. Only the immediately preceding down can be a partner. */
export class InputChords<A> {
  private readonly held = new Map<Contact, A>();
  private readonly chords: ActionChords<A>;
  private last: Contact | undefined;
  private at = 0;

  constructor(chords: ActionChords<A>) {
    this.chords = chords;
  }

  /** Record a down at its input timestamp, without waiting to see whether another will follow. */
  press(id: Contact, action: A, atMs: number): A {
    const previous = this.last;
    const gap = atMs - this.at;
    // Subtracting two page timestamps can round an exact frame gap past the limit.
    const roundoffMs = 4 * Number.EPSILON * Math.max(1, Math.abs(atMs));
    this.last = id;
    this.at = atMs;
    this.held.set(id, action);
    if (
      previous === undefined ||
      id === previous ||
      this.held.size !== 2 ||
      !this.held.has(previous) ||
      gap < 0 ||
      gap > this.chords.gapMs + roundoffMs
    )
      return action;
    const other = this.held.get(previous);
    for (const [held, next, together] of this.chords.pairs) {
      if (other === held && action === next) return together;
    }
    return action;
  }

  /** A capture loss cancels the gesture and never imitates a deliberate release. */
  release(id: Contact, cancelled = false): A | undefined {
    const down = this.held.get(id);
    if (!this.held.delete(id)) return undefined;
    if (cancelled || this.last === id) this.last = undefined;
    if (cancelled) return this.chords.cancel;
    for (const [action, up] of this.chords.release) {
      if (action === down && !this.aliasHeld(action)) return up;
    }
    return undefined;
  }

  private aliasHeld(action: A) {
    for (const source of this.held.values()) if (source === action) return true;
    return false;
  }

  /** Hidden pages and focus changes end every in-progress contact. */
  clear(): A | undefined {
    this.last = undefined;
    if (!this.held.size) return undefined;
    this.held.clear();
    return this.chords.cancel;
  }
}
