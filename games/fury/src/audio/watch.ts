import type { Scope } from '../../../../packages/core/src/index';
import { TITLE_TRACK } from '../sim/chart/music';
import { type AudioId, BUTTON_POP } from './ids';

interface Claim {
  readonly ticket: Scope;
  download?: AbortController;
}

type Stop = (id: AudioId, phase: 'network' | 'decoder') => void;

/** Only recordings exclusive to the spectator opening follow its Stop button. */
export class WatchRecordings {
  private next?: Scope;
  private readonly pending = new Map<AudioId, Claim>();

  /** Arm the synchronous level claim, leaving title loads and reservations alone. */
  open(ticket: Scope, stop: Stop) {
    this.next = ticket;
    ticket.onDispose(() => this.close(ticket, stop));
  }

  /** A second level can adopt the same work without inheriting the ticket. */
  take() {
    const ticket = this.next;
    this.next = undefined;
    return ticket;
  }

  /** Each transfer is a separate loader waiter, including when it shares a URL. */
  start(id: AudioId, ticket?: Scope) {
    if (!ticket || id === BUTTON_POP || id === TITLE_TRACK) return undefined;
    const download = new AbortController();
    this.pending.set(id, { ticket, download });
    return download.signal;
  }

  /** Native decode cannot be aborted. Its eventual buffer can still be reclaimed. */
  received(id: AudioId) {
    const claim = this.pending.get(id);
    if (claim) claim.download = undefined;
  }

  /** A second Watch can be the sole new owner of a decode still retiring from Stop. */
  keep(id: AudioId, next?: Scope) {
    if (next && this.pending.get(id)?.ticket.disposed)
      this.pending.set(id, { ticket: next });
    else this.pending.delete(id);
  }

  private close(ticket: Scope, stop: Stop) {
    if (this.next === ticket) this.next = undefined;
    for (const [id, claim] of this.pending) {
      if (claim.ticket !== ticket) continue;
      if (claim.download) {
        this.pending.delete(id);
        stop(id, 'network');
        claim.download.abort();
      } else stop(id, 'decoder');
    }
  }
}
