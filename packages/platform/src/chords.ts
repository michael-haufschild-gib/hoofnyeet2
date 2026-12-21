type Contact = string | number;

/** Ignore only the matching keyboard echo of a controller press or vice versa, whichever arrived second. */
export class ControllerMirrors<A> {
  private readonly keys = new Map<A, number>();
  private readonly pads = new Map<A, number>();

  /** Consume one echo. Equal stamps on the same device are still independent downs. */
  mirrored(device: 'key' | 'pad', action: A, atMs: number) {
    const other = device === 'key' ? this.pads : this.keys;
    if (other.get(action) === atMs) {
      other.delete(action);
      return true;
    }
    const source = device === 'key' ? this.keys : this.pads;
    source.set(action, atMs);
    return false;
  }

  /** A new map or loss of focus ends both sources' pending echoes. */
  clear() {
    this.keys.clear();
    this.pads.clear();
  }
}

/** Physical pairs use the actions declared in the map, in either authored order. */
export interface ActionChords<A> {
  readonly gapMs: number;
  /** While inactive the same controls emit plain presses and their usual releases. */
  readonly active?: () => boolean;
  /** Accept a quick lift between downs. Consume the two presses together. */
  readonly roll?: true;
  /** Cancel a stale sequence before a fresh press, using the original event stamps. */
  readonly sequenceMs?: number;
  readonly pairs: readonly (readonly [held: A, next: A, together: A])[];
  /** A release is reported only after the last physical source of this action lifts. */
  readonly release: readonly (readonly [down: A, up: A])[];
  readonly cancel: A;
}

// Subtracting page timestamps can round an exact boundary past the limit.
function inside(now: number, at: number, gap: number) {
  const roundoffMs = 4 * Number.EPSILON * Math.max(1, Math.abs(now));
  return now >= at && now - at <= gap + roundoffMs;
}

/** Shared by live input and rehearsal. Only the immediately preceding down can be a partner. */
export class InputChords<A> {
  private readonly held = new Map<Contact, A>();
  private readonly chords: ActionChords<A>;
  private last: Contact | undefined;
  private partner: A | undefined;
  private at = 0;

  constructor(chords: ActionChords<A>) {
    this.chords = chords;
  }

  /** The Runner may assign a just-late down to the same tick as an on-time press. */
  interruption(atMs: number): A | undefined {
    const span = this.chords.sequenceMs;
    if (
      span === undefined ||
      this.last === undefined ||
      inside(atMs, this.at, span) ||
      this.chords.active?.() === false
    )
      return;
    return this.chords.cancel;
  }

  /** Record a down at its input timestamp, without waiting to see whether another will follow. */
  press(id: Contact, action: A, atMs: number): A {
    const other = this.partner;
    const active = this.chords.active?.() !== false;
    const pair = active && this.canPair(id, atMs);
    this.last = active ? id : undefined;
    this.at = atMs;
    this.partner = action;
    this.held.set(id, action);
    if (!pair) return action;
    for (const [held, next, together] of this.chords.pairs) {
      if (other !== held || action !== next) continue;
      if (this.chords.roll) this.partner = undefined;
      return together;
    }
    return action;
  }

  private canPair(id: Contact, atMs: number) {
    if (
      this.last === undefined ||
      this.held.has(id) ||
      !inside(atMs, this.at, this.chords.gapMs)
    )
      return false;
    if (this.held.size === 0) return !!this.chords.roll;
    return this.held.size === 1 && this.held.has(this.last);
  }

  /** A capture loss cancels the gesture and never imitates a deliberate release. */
  release(id: Contact, cancelled = false): A | undefined {
    const down = this.held.get(id);
    if (!this.held.delete(id)) return undefined;
    if (cancelled || (this.last === id && !this.chords.roll))
      this.last = undefined;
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
    const pending = this.last !== undefined;
    this.last = undefined;
    this.partner = undefined;
    if (!this.held.size && !pending) return undefined;
    this.held.clear();
    return this.chords.cancel;
  }
}
