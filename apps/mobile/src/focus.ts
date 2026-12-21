import { signal } from '@kiln/core';

type AudioClaim =
  | 'idle'
  | 'granted'
  | 'denied'
  | 'interrupted'
  | 'lost'
  | 'route';

/** Monotone within one bridge. A later gain can overtake an unplug notification. */
export type FocusSnapshot = {
  readonly state: AudioClaim;
  readonly sequence: number;
  readonly interruptedAt: number;
};

/** Native calls never enter the game's input or simulation clock. */
export type OutputLease = {
  acquire(): Promise<FocusSnapshot>;
  abandon(): Promise<FocusSnapshot>;
};

/** Only explicit listening can open output. A denied lease leaves the game playable. */
export class MobileSound {
  readonly output = signal(false);
  readonly availability = signal<'tap' | 'on' | 'unavailable'>('tap');
  private readonly native: OutputLease;
  private readonly interrupt: () => void;
  private latest = -1;
  private heardLoss = 0;
  private request = 0;
  private state: AudioClaim = 'idle';
  private active = false;
  private wanted = false;
  private inFlight = false;
  private attempted = false;
  private leaving: Promise<void> | null = null;
  private closed = false;

  constructor(native: OutputLease, interrupt: () => void) {
    this.native = native;
    this.interrupt = interrupt;
  }

  private show(mode: 'tap' | 'on' | 'unavailable') {
    this.output.set(mode === 'on');
    this.availability.set(mode);
  }

  receive = (value: FocusSnapshot) => {
    if (this.closed || value.sequence <= this.latest) return;
    const paused =
      this.output.get() &&
      (value.interruptedAt > this.heardLoss || value.state !== 'granted');
    this.heardLoss = value.interruptedAt;
    this.latest = value.sequence;
    this.state = value.state;
    if (!this.inFlight && value.state === 'idle') this.attempted = false;
    if (value.state === 'granted' && !paused) return;
    this.show(value.state === 'denied' ? 'unavailable' : 'tap');
    if (paused) {
      this.request++;
      this.inFlight = false;
      this.attempted = false;
      this.interrupt();
    }
  };

  private confirm(next: FocusSnapshot) {
    this.receive(next);
    if (next.sequence === this.latest && this.state === 'granted')
      this.show('on');
    else if (this.state !== 'denied') this.attempted = false;
  }

  private async open(id: number) {
    try {
      // A platform can omit the matching interruption-end notification.
      if (this.leaving) await this.leaving;
      else if (this.state === 'interrupted')
        this.receive(await this.native.abandon());
      if (id !== this.request) return;
      const next = await this.native.acquire();
      if (id === this.request) this.confirm(next);
    } catch {
      if (id === this.request) this.show('unavailable');
    } finally {
      if (id === this.request) this.inFlight = false;
    }
  }

  gesture = () => {
    if (
      !this.active ||
      !this.wanted ||
      this.closed ||
      this.attempted ||
      this.inFlight
    )
      return;
    this.attempted = true;
    this.inFlight = true;
    void this.open(++this.request);
  };

  private async release() {
    try {
      this.receive(await this.native.abandon());
    } catch {
      if (!this.attempted && !this.closed) this.show('unavailable');
    } finally {
      this.leaving = null;
    }
  }

  private relinquish() {
    this.request++;
    const release =
      this.attempted ||
      this.inFlight ||
      this.state === 'granted' ||
      this.state === 'interrupted';
    this.attempted = false;
    this.inFlight = false;
    this.show('tap');
    if (release && !this.leaving) this.leaving = this.release();
  }

  setActive(visible: boolean) {
    if (visible === this.active) return;
    this.active = visible;
    if (!visible) this.relinquish();
  }

  preference = (wantsSound: boolean, manual: boolean) => {
    if (this.wanted !== wantsSound) {
      this.wanted = wantsSound;
      if (!wantsSound) this.relinquish();
    }
    if (!manual || !wantsSound) return;
    if (this.availability.get() === 'unavailable') this.attempted = false;
    this.gesture();
  };

  dispose() {
    if (this.closed) return;
    this.closed = true;
    this.relinquish();
  }
}
