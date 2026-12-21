import type { LifecycleEvent, LifecyclePort, Visibility } from '@kiln/core';
import type { FuryServices } from '@game/fury';
import type { ProfileMirror } from '@kiln/platform';

type Activity = { isActive: boolean };
type Reading = () => Promise<Activity>;

/** Native activity is one input to the platform's combined page lifecycle. */
export class MobileLife implements LifecyclePort {
  private readonly listeners = new Set<(event: LifecycleEvent) => void>();
  private observed = false;
  private current: Visibility = 'hidden';

  get visibility() {
    return this.current;
  }
  on(fn: (event: LifecycleEvent) => void) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  async initial(read: Reading) {
    const snapshot = await read();
    if (!this.observed) this.state(snapshot);
  }

  state = ({ isActive }: Activity) => {
    this.observed = true;
    this.show(isActive ? 'visible' : 'hidden');
  };

  // The host pauses, clears held input and settles on hidden. It still waits for
  // Resume after visible. Don't strand an active player waiting for an OS gain.
  interrupt = () => {
    if (this.current === 'hidden') return;
    this.show('hidden');
    this.show('visible');
  };

  private show(next: Visibility) {
    if (this.current === next) return;
    this.current = next;
    for (const notify of this.listeners) notify(next);
  }
}

type Cancel = () => 'handled' | 'title';

/** Cancel a pending minimize if the player does anything else while storage drains. */
export class MobileBack {
  private owner: Cancel | null = null;
  private choice = 0;
  private readonly mirror: Pick<ProfileMirror, 'drain'>;
  private readonly minimize: () => Promise<void>;
  constructor(
    mirror: Pick<ProfileMirror, 'drain'>,
    minimize: () => Promise<void>,
  ) {
    this.mirror = mirror;
    this.minimize = minimize;
  }
  subscribe: NonNullable<FuryServices['onSystemBack']> = (listen) => {
    this.owner = listen;
    return () => {
      if (this.owner === listen) this.owner = null;
    };
  };
  cancel = () => {
    this.choice++;
  };
  request = async () => {
    const choice = ++this.choice;
    const screen = this.owner;
    if (screen?.() !== 'title') return;
    if (
      !(await this.mirror.drain()) ||
      this.choice !== choice ||
      screen !== this.owner
    )
      return;
    await this.minimize();
  };
}
