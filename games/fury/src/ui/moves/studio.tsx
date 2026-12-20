import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';
import type { Host } from '../../../../../packages/host/src/index';
import { GameViewport } from '../../../../../packages/react/src/index';
import { FOOTWORK_BILL } from '../../content/footwork';
import { bindPracticePad } from '../../input';
import { CHORD_MS, PRESS_MS } from '../../sim/footwork';
import type { Side } from '../../sim/types/types';
import type { PracticeRoom } from '../../practice';
import { usePracticeMouse } from '../keyboard/practice-mouse';
import { MenuButton } from '../paper/button';
import { CountStrip, PracticePads } from './pads';
import { PracticeTools, useRehearsal, type MoveLesson } from './rehearse';
import { earnedSide, MOVE_CALLS } from './rehearsal';
import { usePracticeRoom, type PracticeVenue } from './use-practice-room';

interface RoomProps extends PracticeVenue {
  lesson: MoveLesson;
  select: (to?: number) => void;
  onBack: () => void;
}

type Trial = ReturnType<typeof useRehearsal>;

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

function startAgain(lesson: MoveLesson) {
  const first = lesson.figure.notes[0];
  return first ? 'Start again with ' + MOVE_CALLS[first.key].name : '';
}

function practiceHint(lesson: MoveLesson) {
  const pairs = lesson.figure.notes.some((box) => box.key.length === 2);
  const detail = pairs ? 'Pairs within ' + CHORD_MS + ' ms' : 'Your taps below';
  return PRESS_MS + ' ms to next tap · ' + detail;
}

function Reprise({
  room,
  host,
  lesson,
  side,
  done,
}: {
  room: PracticeRoom;
  host: Host;
  lesson: MoveLesson;
  side: Side;
  done: () => void;
}) {
  const close = useRef<HTMLButtonElement>(null);
  const { code } = lesson.figure;
  useLayoutEffect(() => {
    close.current?.focus({ preventScroll: true });
    return room.perform(code, side, done);
  }, [room, code, side, done]);
  return (
    <>
      <FloorWindow room={room} host={host} />
      <footer>
        <h2>
          {FOOTWORK_BILL[code].name}
          <span className="fury-act-reach">{startAgain(lesson)}</span>
        </h2>
        <MenuButton className="fury-back" ref={close} onClick={done}>
          Skip
        </MenuButton>
      </footer>
    </>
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
  useLayoutEffect(() => {
    const node = reset.current;
    if (
      !node
        ?.closest('.fury-practice-take')
        ?.querySelector('.fury-drums button:focus')
    )
      node?.focus({ preventScroll: true });
  }, []);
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
  const done = trial.round.mode === 'play' && trial.round.call.kind !== 'next';
  return (
    <>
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
      <FloorWindow key={won ? 'won' : 'take'} room={room} host={host} />
      {won ? (
        <Revisit guide={guide} again={again} replay={replay} />
      ) : (
        <Buttons trial={trial} />
      )}
      <p className="fury-score-key">
        {done ? startAgain(lesson) : practiceHint(lesson)}
      </p>
      <CountStrip
        figure={lesson.figure}
        round={trial.round}
        intro={guide?.cue}
      />
    </>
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
  const { room, retry } = usePracticeRoom(props);
  const session = typeof room === 'string' ? null : room;
  const trial = useRehearsal(host.platform, lesson, session);
  const side = earnedSide(lesson.figure, trial.round);
  const [finished, end] = useState<Trial['round'] | null>(null);
  const { round } = trial;
  const done = useCallback(() => end(round), [round]);
  const playing = side !== null && finished !== round;
  const back = playing ? done : onBack;
  const dialog = useRef<HTMLDialogElement>(null);
  const mouse = usePracticeMouse(dialog, trial, session !== null);
  usePad(dialog, host, trial, session !== null);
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
      onKeyDown={session ? trial.onKeyDown : undefined}
      onKeyUp={trial.onKeyUp}
      {...mouse}
    >
      {art === null && <GameViewport host={host} className="fury-canvas" />}
      {typeof room === 'string' ? (
        <Doors status={room} retry={retry} back={back} />
      ) : (
        <div className={playing ? 'fury-performance' : 'fury-practice-take'}>
          {playing ? (
            <Reprise
              room={room}
              host={host}
              lesson={lesson}
              side={side}
              done={done}
            />
          ) : (
            <Take
              host={host}
              room={room}
              lesson={lesson}
              back={onBack}
              trial={trial}
              again={(to) => {
                trial.reset();
                props.select(to);
              }}
              replay={() => end(null)}
            />
          )}
          <PracticePads trial={trial} />
        </div>
      )}
    </dialog>
  );
}
