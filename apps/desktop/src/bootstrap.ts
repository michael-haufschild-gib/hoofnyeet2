import {
  decodeSave,
  type LifecycleEvent,
  type LifecyclePort,
  type SaveSchema,
  type Visibility,
} from '@kiln/core';
import { type DesktopProfile, ProfileMirror } from './mirror.ts';

/** Classify old, malformed and newer saves with the same decoder used by openStore. */
export function readProfile<T>(
  bridge: DesktopProfile,
  snapshot: Awaited<ReturnType<DesktopProfile['load']>>,
  schema: SaveSchema<T>,
) {
  const opened = decodeSave(
    schema,
    (key) => snapshot.find((item) => item.key === key)?.text ?? null,
  );
  const protect = opened.from === 'fresh' && opened.why !== 'empty';
  return new ProfileMirror(bridge, snapshot, protect);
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
