import {
  useCallback,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
} from 'react';
import type { Host } from '../../../../../packages/host/src/index';
import type { FuryAudio } from '../../audio/audio';
import type { FuryKit } from '../../game';
import { PracticeRoom, type PracticePictures } from '../../practice';
import { reloadNeeded } from '../fury-crash';

/** A paused run lends the current kit. Only a title rehearsal can borrow the book's pictures. */
export interface PracticeVenue {
  earned: number;
  host: Host;
  audio: FuryAudio;
  art: FuryKit['art'] | null;
  pictures?: PracticePictures | undefined;
}

function practiceFailure(art: PracticeVenue['art'], error: unknown) {
  return !art && reloadNeeded(error) ? 'reload' : 'failed';
}

function useRenderer(host: Host) {
  const subscribe = useCallback(
    (notify: () => void) => {
      const events = ['lost', 'restored', 'recreated', 'failed'] as const;
      const leave = events.map((event) => host.render.on(event, notify));
      return () => {
        for (const stop of leave) stop();
      };
    },
    [host],
  );
  return useSyncExternalStore(subscribe, () => host.render.state);
}

/** Share the host canvas and media across the lesson, its replay and the reward. */
export function usePracticeRoom({
  host,
  audio,
  art,
  pictures,
  earned,
}: PracticeVenue) {
  const [room, setRoom] = useState<
    PracticeRoom | 'loading' | 'failed' | 'reload'
  >('loading');
  const [attempt, again] = useState(0);
  useLayoutEffect(() => {
    const owner = new PracticeRoom(host, audio, art, pictures);
    let left = false;
    void owner.open(earned).then(
      (ready) => {
        if (!left && ready) setRoom(owner);
      },
      (error: unknown) => {
        owner.dispose();
        if (!left) setRoom(practiceFailure(art, error));
      },
    );
    return () => {
      left = true;
      owner.dispose();
    };
  }, [host, audio, art, pictures, earned, attempt]);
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
