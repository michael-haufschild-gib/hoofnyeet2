import { useLayoutEffect, useState, useRef } from 'react';
import { signal } from '../../../../../packages/core/src/index';
import type { PreparedHost } from '../../../../../packages/host/src/index';
import {
  openStore,
  type SaveStore,
} from '../../../../../packages/platform/src/index';
import { useSignal } from '../../../../../packages/react/src/index';
import { furyAudio, type FuryServices } from '../../launch';
import type { FuryAudio } from '../../audio/audio';
import type { FuryPlayback } from '../../audio/menu';
import { FURY_SAVE, type FurySave } from '../../save/save';

/** Why the latest write kept no progress, or an empty string. */
function problemOf(result: 'ok' | 'quota' | 'blocked' | 'unavailable') {
  if (result === 'ok') return '';
  return result === 'quota'
    ? 'Storage is full. Progress wasn’t saved.'
    : 'Storage is blocked. Progress wasn’t saved.';
}

function saveWarning(store: SaveStore<FurySave>) {
  const { opened } = store;
  if (opened.from !== 'fresh') return '';
  if (opened.why === 'newer')
    return 'A newer version made your save. This game can’t overwrite it.';
  if (opened.why === 'corrupt')
    return 'Your save is damaged. A new game will start at level 1.';
  return '';
}

interface SavedTitle {
  save: FurySave;
  audio: FuryAudio;
  problem: string;
}

function applyMix(
  audio: FuryAudio,
  sound: FuryServices['sound'],
  save: FurySave,
  manual: boolean,
) {
  audio.setMix(save);
  sound?.preference(save.music || save.effects, manual);
}

function usePlayback(
  current: SavedTitle | null,
  sound: FuryServices['sound'],
): FuryPlayback | null {
  const access = useSignal(sound?.availability ?? null);
  const playback = useSignal(current?.audio.menu.status ?? null);
  if (!playback || !access || access === 'on') return playback;
  return {
    music: playback.music === 'off' ? 'off' : access,
    effects: playback.effects === 'off' ? 'off' : access,
  };
}

/** The title and the run take turns owning the store, including changes from other tabs. */
export function useTitleSave(
  host: PreparedHost,
  open: boolean,
  sound: FuryServices['sound'],
) {
  const store = useRef<SaveStore<FurySave> | null>(null);
  const [shown] = useState(() => signal<SavedTitle | null>(null));
  const current = useSignal(shown);
  const playback = usePlayback(current, sound);
  useLayoutEffect(() => {
    if (!open) return undefined;
    const { kv, lifecycle } = host.platform;
    const opened = openStore(FURY_SAVE, kv, lifecycle);
    store.current = opened;
    const audio = shown.get()?.audio ?? furyAudio(host);
    const display = (save: FurySave, problem = '') => {
      applyMix(audio, sound, save, false);
      shown.set({ audio, save, problem });
    };
    display(opened.read(), saveWarning(opened));
    const leave = audio.menu.open(lifecycle);
    const unbind = host.platform.input.onGesture(audio.menu.gesture);
    const stop = opened.external((save) => display(save));
    return () => {
      unbind();
      leave();
      stop();
      opened.close();
      store.current = null;
    };
  }, [host, open, shown, sound]);
  const toggle = (part: 'music' | 'effects', unlock: boolean) => {
    const opened = store.current;
    if (unlock || !opened || !current) return;
    const enabled = !opened.read()[part];
    const result = opened.commit((latest) => ({ ...latest, [part]: enabled }));
    const save = opened.read();
    const problem =
      result === 'blocked'
        ? saveWarning(opened) || problemOf(result)
        : problemOf(result);
    const { audio } = current;
    applyMix(audio, sound, save, enabled);
    shown.set({ audio, save, problem });
  };
  return { current, toggle, playback };
}
