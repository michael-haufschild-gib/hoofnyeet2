import {
  type RefObject,
  useCallback,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
} from 'react';
import type { PreparedHost } from '../../../../../packages/host/src/index';
import { useSignal } from '../../../../../packages/react/src/index';
import { activateFury, playingHost } from '../../launch';
import type { FuryAudio } from '../../audio/audio';
import type { FuryKit } from '../../game';
import type { PracticePictures, PracticeRoom } from '../../practice';
import { bookPractice, openingModules, reloadNeeded } from '../../modules';

/** A paused run lends the current kit. Only a title rehearsal can borrow the book's pictures. */
export interface PracticeVenue {
  earned: number;
  host: PreparedHost;
  audio: FuryAudio;
  art: FuryKit['art'] | null;
  pictures?: RefObject<PracticePictures | undefined> | undefined;
}

function practiceFailure(art: PracticeVenue['art'], error: unknown) {
  return !art && reloadNeeded(error) ? 'reload' : 'failed';
}

function useRenderer(host: PreparedHost) {
  const value = useSignal(host.current);
  const render = playingHost(value)?.render;
  const subscribe = useCallback(
    (notify: () => void) => {
      if (!render) return () => {};
      const events = ['lost', 'restored', 'recreated', 'failed'] as const;
      const leave = events.map((event) => render.on(event, notify));
      return () => {
        for (const stop of leave) stop();
      };
    },
    [render],
  );
  return useSyncExternalStore(subscribe, () => render?.state ?? 'ready');
}

type RoomState = PracticeRoom | 'loading' | 'failed' | 'reload';

function openRoom(
  { host, audio, art, pictures, earned }: PracticeVenue,
  setRoom: (room: RoomState) => void,
) {
  let owner: PracticeRoom | undefined;
  let left = false;
  const booking = bookPractice(art ? 'resident' : 'load');
  async function open() {
    const [{ PracticePictures, PracticeRoom }, live] = await openingModules(
      booking,
      activateFury(host),
    );
    if (left) return;
    if (pictures) pictures.current ??= new PracticePictures(live);
    owner = new PracticeRoom(live, audio, art, pictures?.current);
    const ready = await owner.open(earned);
    if (!left && ready) setRoom(owner);
  }
  void open().catch((error: unknown) => {
    if (left) return;
    owner?.dispose();
    owner = undefined;
    setRoom(practiceFailure(art, error));
  });
  return () => {
    left = true;
    owner?.dispose();
  };
}

/** Share the host canvas and media across the lesson, its replay and the reward. */
export function usePracticeRoom({
  host,
  audio,
  art,
  pictures,
  earned,
}: PracticeVenue) {
  const [room, setRoom] = useState<RoomState>('loading');
  const [attempt, again] = useState(0);
  useLayoutEffect(
    () => openRoom({ host, audio, art, pictures, earned }, setRoom),
    [host, audio, art, pictures, earned, attempt],
  );
  const state = useRenderer(host);
  return {
    room:
      state === 'ready' ? room : state === 'lost' ? 'loading' : 'unavailable',
    retry: () => {
      setRoom('loading');
      again(attempt + 1);
    },
  };
}
