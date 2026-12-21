import { signal, type Signal } from '../../../../packages/core/src/index';
import {
  openStore,
  type Platform,
} from '../../../../packages/platform/src/index';
import { VIBRATION_SAVE } from '../save/vibration';

/** A sound-only host can omit phone settings entirely. */
export type PlaybackDevice = Pick<Platform, 'frames' | 'haptics'> &
  Partial<
    Pick<Platform, 'deviceClass' | 'kv' | 'lifecycle' | 'caps' | 'suspendMedia'>
  >;

// A single short tap can punctuate a big moment. Let a whole flurry go by
// before another. No queued work can spill into a pause or the next level.
const REST_MS = 3_000;

/** The phone's own switch, shared by the title, pause and every attempt. */
export function openVibration(page: PlaybackDevice): {
  readonly enabled: Signal<boolean>;
  readonly temporary: Signal<boolean>;
  readonly toggle: () => void;
  pulse(ms: number): void;
  close(): void;
} | null {
  const { deviceClass, caps, kv, lifecycle, frames, haptics } = page;
  if (
    deviceClass !== 'mobile' ||
    caps?.vibration !== 'supported' ||
    !kv ||
    !lifecycle
  )
    return null;
  const store = openStore(VIBRATION_SAVE, kv, lifecycle);
  const enabled = signal(store.read().enabled);
  const temporary = signal(false);
  const unwatch = store.external((value) => {
    enabled.set(value.enabled);
    temporary.set(false);
  });
  let nextMs = 0;
  let closed = false;
  return {
    enabled,
    temporary,
    toggle: () => {
      const on = !enabled.get();
      const result = store.commit(() => ({ enabled: on }));
      enabled.set(on);
      temporary.set(result !== 'ok');
    },
    pulse(ms: number) {
      if (closed || !enabled.get() || lifecycle.visibility !== 'visible')
        return;
      const now = frames.now();
      if (now < nextMs) return;
      nextMs = now + REST_MS;
      haptics.pulse(ms);
    },
    close() {
      closed = true;
      unwatch();
      store.close();
    },
  };
}
