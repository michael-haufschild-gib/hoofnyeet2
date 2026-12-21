import type { LifecycleEvent, LifecyclePort, Visibility } from '@kiln/core';
import type {
  ProfileWriter,
  ProfileRecord,
  ProfileMirror,
} from '@kiln/platform';

/** Preload owns profile selection, file paths and shutdown. */
export type DesktopProfile = ProfileWriter & {
  load(): Promise<ProfileRecord[]>;
  retry(): void;
  beforeExit(
    finish: () => Promise<boolean>,
    visibility: (next: Visibility) => void,
  ): void;
};

/**
 * The first React commit can be an empty main while the host opens.
 * Remove the cartoon in the same paint as the title or a recovery screen.
 */
export function keepOpening(root: HTMLElement, opening: HTMLElement) {
  const watch = new MutationObserver(() => {
    if (!root.querySelector(':scope > main > *')) return;
    watch.disconnect();
    opening.remove();
  });
  watch.observe(root, { childList: true, subtree: true });
}

/** Close uses the host's clean page exit, even after a minimize already flushed the run. */
export function exitLifecycle(
  bridge: DesktopProfile,
  mirror: ProfileMirror,
): LifecyclePort {
  const listeners = new Set<(event: LifecycleEvent) => void>();
  let visibility: Visibility = 'visible';
  const report = (next: Visibility, event: LifecycleEvent) => {
    if (visibility === next && event !== 'pagehide') return;
    visibility = next;
    for (const listener of listeners) listener(event);
  };
  bridge.beforeExit(
    async () => {
      report('hidden', 'pagehide');
      return mirror.drain();
    },
    (next) => report(next, next),
  );
  return {
    get visibility() {
      return visibility;
    },
    on(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
