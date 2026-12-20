import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from 'react';
import type { Host } from '../../../../../packages/host/src/index';
import { GameViewport } from '../../../../../packages/react/src/index';
import type { FuryAudio } from '../../audio/audio';
import { FOOTWORK_BILL } from '../../content/footwork';
import { bindPracticePad } from '../../input';
import type { FootCode } from '../../sim/types/footwork';
import type { Side } from '../../sim/types/types';
import type { FuryKit } from '../../game';
import { PracticeRoom, type PracticePictures } from '../../practice';
import { MenuButton } from '../paper/button';
import { CountStrip, PracticePads } from './pads';
import { PracticeTools, useRehearsal, type MoveLesson } from './rehearse';
import { earnedSide } from './rehearsal';

interface RoomProps {
  host: Host;
  audio: FuryAudio;
  art: FuryKit['art'] | null;
  pictures: PracticePictures | undefined;
  lesson: MoveLesson;
  select: (to?: number) => void;
  onBack: () => void;
}

type Trial = ReturnType<typeof useRehearsal>;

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

function useRoom({ host, audio, art, pictures }: RoomProps) {
  const [room, setRoom] = useState<PracticeRoom | 'loading' | 'failed'>(
    'loading',
  );
  const [attempt, again] = useState(0);
  useLayoutEffect(() => {
    const owner = new PracticeRoom(host, audio, art, pictures);
    let left = false;
    void owner.open().then(
      (ready) => {
        if (!left && ready) setRoom(owner);
      },
      () => {
        owner.dispose();
        if (!left) setRoom('failed');
      },
    );
    return () => {
      left = true;
      owner.dispose();
    };
  }, [host, audio, art, pictures, attempt]);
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

function FloorWindow({ room, host }: { room: PracticeRoom; host: Host }) {
  const windowRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const box = windowRef.current?.getBoundingClientRect();
      if (box) room.place(box);
    };
    fit();
    return host.platform.viewport.subscribe(fit);
  }, [host, room]);
  return (
    <div ref={windowRef} className="fury-practice-window" aria-hidden="true" />
  );
}

function Doors({
  status,
  retry,
  back,
}: {
  status: string;
  retry: () => void;
  back: () => void;
}) {
  return (
    <div className="fury-practice-doors">
      <h2>Practice</h2>
      <output>
        {status === 'loading'
          ? 'Setting up the ring…'
          : 'The ring couldn’t open.'}
      </output>
      {status === 'failed' && (
        <MenuButton onClick={retry}>Try again</MenuButton>
      )}
      <MenuButton className="fury-back" onClick={back}>
        Back
      </MenuButton>
    </div>
  );
}

function Reprise({
  room,
  host,
  code,
  side,
  done,
}: {
  room: PracticeRoom;
  host: Host;
  code: FootCode;
  side: Side;
  done: () => void;
}) {
  const close = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    close.current?.focus({ preventScroll: true });
    room.perform(code, side, done);
    return () => room.stop();
  }, [room, code, side, done]);
  return (
    <div className="fury-performance">
      <FloorWindow room={room} host={host} />
      <footer>
        <h2>{FOOTWORK_BILL[code].name}</h2>
        <MenuButton className="fury-back" ref={close} onClick={done}>
          Skip
        </MenuButton>
      </footer>
    </div>
  );
}

interface RevisitProps {
  guide: MoveLesson['guide'];
  again: (to?: number) => void;
  replay: () => void;
}

function Revisit({ guide, again, replay }: RevisitProps) {
  const first = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => first.current?.focus(), []);
  return (
    <div className="fury-revisit">
      <MenuButton ref={first} onClick={() => again()}>
        Practice again
      </MenuButton>
      <MenuButton
        onClick={(event) => {
          event.preventDefault();
          replay();
        }}
      >
        Replay
      </MenuButton>
      {guide?.more && (
        <MenuButton className="fury-next-act" onClick={() => again(guide.next)}>
          {guide.label}
          <small>{guide.name}</small>
        </MenuButton>
      )}
    </div>
  );
}

function Buttons({ trial }: { trial: Trial }) {
  const reset = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => reset.current?.focus({ preventScroll: true }), []);
  const done = trial.round.mode === 'play' && trial.round.call.kind !== 'next';
  useLayoutEffect(() => {
    const node = reset.current;
    if (
      done &&
      node
        ?.closest('[data-kiln-pad]')
        ?.querySelector('.fury-drums button:focus')
    )
      node.focus({ preventScroll: true });
  }, [done]);
  return (
    <PracticeTools trial={trial}>
      <MenuButton
        ref={reset}
        className={done ? 'fury-retry-move' : undefined}
        onClick={trial.reset}
      >
        {done ? 'Retry' : 'Reset'}
      </MenuButton>
    </PracticeTools>
  );
}

interface TakeProps {
  host: Host;
  room: PracticeRoom;
  trial: Trial;
  lesson: MoveLesson;
  back: () => void;
  again: RevisitProps['again'];
  replay: () => void;
}

function Take({ host, room, trial, lesson, back, again, replay }: TakeProps) {
  useLayoutEffect(() => room.rehearse(), [room]);
  const { guide } = lesson;
  const won = earnedSide(lesson.figure, trial.round) !== null;
  return (
    <div className="fury-practice-take">
      <header>
        <MenuButton className="fury-back" onClick={back}>
          Back
        </MenuButton>
        <h2>
          {FOOTWORK_BILL[lesson.figure.code].name}
          {guide && (
            <span className="fury-act-reach" aria-hidden="true">
              {guide.targets.label}
            </span>
          )}
        </h2>
        {guide && <span className="fury-sr">{guide.targets.spoken}</span>}
      </header>
      <FloorWindow room={room} host={host} />
      {won ? (
        <div className="fury-gag-tally">
          {FOOTWORK_BILL[lesson.figure.code].payoff}
        </div>
      ) : (
        <Buttons trial={trial} />
      )}
      <p className="fury-score-key">
        {guide
          ? Math.round(lesson.beat * 500) + ' ms/box'
          : Math.round(60 / lesson.beat) + ' BPM'}{' '}
        · Move above · Your taps below
      </p>
      <CountStrip
        figure={lesson.figure}
        round={trial.round}
        intro={guide?.cue}
      />
      {won ? (
        <Revisit guide={guide} again={again} replay={replay} />
      ) : (
        <PracticePads trial={trial} />
      )}
    </div>
  );
}

function usePad(
  dialog: RefObject<HTMLDialogElement | null>,
  host: Host,
  trial: Trial,
  ready: boolean,
) {
  useLayoutEffect(() => {
    const node = dialog.current;
    if (!node || !ready) return undefined;
    return bindPracticePad(node, (key, phase) => {
      const contact = 'pad' + key;
      if (phase === 'down')
        trial.down(contact, key, host.platform.frames.now());
      else trial.up(contact);
    });
  }, [dialog, host, trial, ready]);
}

/** Practice alone can earn a show here. A title drill borrows the otherwise unmounted canvas. */
export function PracticeFloor(props: RoomProps) {
  const { host, art, lesson, onBack } = props;
  const { room, retry } = useRoom(props);
  const session = typeof room === 'string' ? null : room;
  const trial = useRehearsal(host.platform, lesson, session);
  const side = earnedSide(lesson.figure, trial.round);
  const [finished, end] = useState(false);
  const done = useCallback(() => end(true), []);
  const playing = side !== null && !finished;
  const back = playing ? done : onBack;
  const dialog = useRef<HTMLDialogElement>(null);
  usePad(dialog, host, trial, session !== null && side === null);
  useLayoutEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="fury-moves fury-studio"
      aria-label="Practice"
      data-kiln-arrows=""
      onCancel={(event) => {
        event.preventDefault();
        back();
      }}
      onKeyDown={session && side === null ? trial.onKeyDown : undefined}
      onKeyUp={trial.onKeyUp}
    >
      {art === null && <GameViewport host={host} className="fury-canvas" />}
      {typeof room === 'string' ? (
        <Doors status={room} retry={retry} back={back} />
      ) : playing ? (
        <Reprise
          room={room}
          host={host}
          code={lesson.figure.code}
          side={side}
          done={done}
        />
      ) : (
        <Take
          key={side}
          host={host}
          room={room}
          lesson={lesson}
          back={onBack}
          trial={trial}
          again={(to) => {
            trial.reset();
            end(false);
            props.select(to);
          }}
          replay={() => end(false)}
        />
      )}
    </dialog>
  );
}
